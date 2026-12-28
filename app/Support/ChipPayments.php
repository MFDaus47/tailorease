<?php

namespace App\Support;

use App\Exceptions\InvalidOrderTransition;
use App\Exceptions\StaleOrderTransition;
use App\Models\Order;
use App\Models\Payment;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use MongoDB\BSON\UTCDateTime;

/**
 * Online payments through CHIP Collect. CHIP is the only source of truth: a callback or a
 * customer returning from CHIP only makes us ask CHIP for the purchase, and a payment counts
 * only when CHIP says it is paid for exactly the amount we asked for. So a forged callback
 * can cause a lookup, never a payment.
 */
class ChipPayments
{
    /** Purchase statuses that mean the money is in. */
    private const PAID = ['paid', 'cleared', 'settled'];

    /** Statuses after which the purchase can never be paid. `error` is not here: the customer may retry on CHIP's page. */
    private const DEAD = ['cancelled', 'expired', 'blocked'];

    public static function enabled(): bool
    {
        return filled(config('payment.chip.brand_id')) && filled(config('payment.chip.secret_key'));
    }

    /**
     * Creates the CHIP purchase for a pending payment and stores where to send the customer.
     *
     * @throws \Throwable when CHIP cannot be reached or refuses; the caller removes the payment
     */
    public static function start(Payment $payment, Order $order, ?string $back = null): void
    {
        // A QR is paid on a phone that may not be signed in, so it gets its own return page.
        $back ??= route('orders.payments.chip-return', $order);
        $callback = route('chip.callback');

        $purchase = self::http()->post('purchases/', [
            'brand_id' => config('payment.chip.brand_id'),
            'client' => ['email' => (string) $order->customer?->email],
            'purchase' => [
                'currency' => 'MYR',
                // CHIP prices are in sen, like ours.
                'products' => [['name' => ucfirst((string) $payment->kind).' for '.($order->number ?: 'your order'), 'price' => (int) $payment->amount_sen, 'quantity' => 1]],
                'due_strict' => true,
            ],
            'due' => now()->addMinutes((int) config('payment.chip.expires_minutes'))->timestamp,
            'reference' => (string) $payment->id,
            'success_redirect' => $back,
            'failure_redirect' => $back,
            'cancel_redirect' => $back,
            // CHIP accepts a callback only on the default port, so on localhost:8000 we rely on the return page and chip:sync.
            ...(parse_url($callback, PHP_URL_PORT) === null ? ['success_callback' => $callback] : []),
        ])->throw()->json();

        $id = $purchase['id'] ?? null;
        $url = $purchase['checkout_url'] ?? null;
        throw_unless(is_string($id) && is_string($url), \RuntimeException::class, 'CHIP did not return a purchase.');

        $payment->update(['chip_purchase_id' => $id, 'chip_checkout_url' => $url, 'reference' => $id]);
    }

    /** Asks CHIP where a pending payment stands and settles or closes it. Safe to call any number of times. */
    public static function sync(Payment $payment): void
    {
        if ($payment->method !== 'chip' || ! filled($payment->chip_purchase_id)) {
            return;
        }

        try {
            $response = self::http()->get("purchases/{$payment->chip_purchase_id}/");
        } catch (ConnectionException $e) {
            Log::warning('chip.unreachable', ['payment_id' => (string) $payment->id, 'error' => $e->getMessage()]);

            return;
        }

        if ($response->status() === 404) {
            self::reject($payment, 'CHIP has no such purchase.');

            return;
        }

        if ($response->failed()) {
            Log::warning('chip.lookup_failed', ['payment_id' => (string) $payment->id, 'status' => $response->status()]);

            return;
        }

        $status = (string) $response->json('status');

        if (in_array($status, self::PAID, true)) {
            $total = 0;

            foreach ((array) $response->json('purchase.products') as $line) {
                $total += (int) data_get($line, 'price', 0) * (int) data_get($line, 'quantity', 1);
            }

            if ($response->json('id') !== $payment->chip_purchase_id || $total !== (int) $payment->amount_sen) {
                Log::error('chip.amount_mismatch', ['payment_id' => (string) $payment->id, 'expected_sen' => (int) $payment->amount_sen, 'chip_sen' => $total]);

                return;
            }

            self::settle($payment);
        } elseif (in_array($status, self::DEAD, true)) {
            self::reject($payment, "Not completed on CHIP ({$status}).");
        }
    }

    /** Stops a purchase being paid later. Best effort: a late payment is still caught by settle(). */
    public static function cancel(Payment $payment): void
    {
        try {
            self::http()->post("purchases/{$payment->chip_purchase_id}/cancel/");
        } catch (ConnectionException $e) {
            Log::warning('chip.cancel_failed', ['payment_id' => (string) $payment->id, 'error' => $e->getMessage()]);
        }
    }

    /** Closes a pending payment and frees the order's slot, so the customer can pay again. */
    public static function reject(Payment $payment, string $why): void
    {
        $closed = Payment::query()->where('_id', $payment->getKey())->where('status', Payment::PENDING)->toBase()
            ->update(['$set' => ['status' => Payment::REJECTED, 'note' => $why, 'active_key' => null, 'updated_at' => new UTCDateTime(now())]]);

        if ($closed === 1) {
            Log::info('payment.rejected', ['payment_id' => (string) $payment->id, 'order_id' => (string) $payment->order_id, 'kind' => $payment->kind, 'by' => 'chip', 'why' => $why]);
        }
    }

    /** Marks the payment verified, moves a deposit's order on, and tells both sides. */
    private static function settle(Payment $payment): void
    {
        $order = Order::with('customer')->find((string) $payment->order_id);

        // Only a pending payment can be claimed, so a repeated callback does nothing.
        $claimed = Payment::query()->where('_id', $payment->getKey())->where('status', Payment::PENDING)->toBase()
            ->update(['$set' => ['status' => Payment::VERIFIED, 'verified_at' => new UTCDateTime(now()), 'updated_at' => new UTCDateTime(now())]]);

        if ($claimed !== 1) {
            // Paid on CHIP after the customer or an order cancellation closed it here: money with no payment to match.
            if ($payment->fresh()?->status === Payment::REJECTED) {
                Log::error('chip.paid_but_closed', ['payment_id' => (string) $payment->id, 'purchase' => $payment->chip_purchase_id]);
                Notifier::toTailors('payment', 'Online payment needs attention', 'CHIP took '.Money::format((int) $payment->amount_sen)." for {$order?->number}, but that payment was already closed here. Check CHIP and refund or record it.", (string) $payment->order_id);
            }

            return;
        }

        Log::info('payment.verified', ['payment_id' => (string) $payment->id, 'order_id' => (string) $payment->order_id, 'kind' => $payment->kind, 'amount_sen' => (int) $payment->amount_sen, 'by' => 'chip']);

        if (! $order) {
            return;
        }

        $label = ucfirst((string) $payment->kind);
        $money = Money::format((int) $payment->amount_sen);
        $reference = (string) ($order->number ?: 'your order');

        if ($payment->kind === 'deposit') {
            try {
                $order->transitionTo('deposit_paid', null, 'Deposit paid online via CHIP');
            } catch (InvalidOrderTransition|StaleOrderTransition $e) {
                // The money is real, so the payment stays verified; a tailor decides what to do with the order.
                Log::error('chip.order_not_moved', ['payment_id' => (string) $payment->id, 'order_id' => (string) $order->id, 'error' => $e->getMessage()]);
                Notifier::toTailors('payment', 'Online deposit needs attention', "{$money} was paid online for {$reference}, but the order could not move to deposit paid.", (string) $order->id);
            }
        }

        Notifier::to((string) $order->customer_id, 'payment', "{$label} received", "Your {$payment->kind} of {$money} for {$reference} was paid online. Thank you.", (string) $order->id, mail: true);
        Notifier::toTailors('payment', "{$label} paid online", "{$money} was paid online for {$reference}.", (string) $order->id);
    }

    private static function http(): PendingRequest
    {
        return Http::withToken((string) config('payment.chip.secret_key'))
            ->baseUrl(rtrim((string) config('payment.chip.base_url'), '/'))
            ->acceptJson()
            ->timeout(15);
    }
}
