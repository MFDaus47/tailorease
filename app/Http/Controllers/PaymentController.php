<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\Payment;
use App\Support\Money;
use App\Support\Notifier;
use App\Support\OrderFormatter;
use App\Support\PaymentFormatter;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use MongoDB\BSON\UTCDateTime;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Customers pay the tailor directly and submit a reference or receipt. Nothing counts
 * until a tailor verifies it. Verifying a deposit is what moves an order to deposit paid.
 */
class PaymentController extends Controller
{
    public function checkout(Request $request, Order $order): Response
    {
        $order = $this->customerOrder($request, $order);
        $kind = $this->kindFor($order);
        $pending = $kind ? $this->livePayment($order, $kind) : null;

        return Inertia::render('Checkout', [
            'order' => OrderFormatter::forCustomer($order),
            'kind' => $kind,
            'methods' => config('payment.methods'),
            'instructions' => config('payment.instructions'),
            'pending' => $pending ? PaymentFormatter::present($pending) : null,
        ]);
    }

    public function store(Request $request, Order $order): RedirectResponse
    {
        $order = $this->customerOrder($request, $order);

        $data = $request->validate([
            'kind' => ['required', 'in:deposit,balance'],
            'method' => ['required', Rule::in(config('payment.methods'))],
            'reference' => [Rule::requiredIf(fn () => $request->input('method') !== 'cash'), 'nullable', 'string', 'max:100'],
            'receipt' => ['nullable', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:'.config('payment.receipt_max_kb')],
        ]);
        $kind = $data['kind'];

        if ($kind === 'deposit' && $order->status !== 'accepted') {
            return $this->redirectFailed($order, 'The deposit can be paid after the tailor accepts the order.');
        }

        if ($kind === 'balance' && $order->status !== 'ready') {
            return $this->redirectFailed($order, 'The balance can be paid when the order is ready.');
        }

        if ($this->livePayment($order, $kind)) {
            return $this->redirectFailed($order, 'A payment for this is already waiting for the tailor or has been verified.');
        }

        $receiptPath = $request->file('receipt')?->store('payment-receipts', 'local');

        try {
            $payment = Payment::create([
                'order_id' => (string) $order->id,
                'kind' => $kind,
                'method' => $data['method'],
                // Always the server's figure. The customer cannot choose what they owe.
                'amount_sen' => $kind === 'deposit' ? (int) $order->deposit_sen : (int) $order->remaining_balance_sen,
                'status' => Payment::PENDING,
                'reference' => $data['method'] === 'cash' ? null : ($data['reference'] ?? null),
                'receipt_path' => $receiptPath ?: null,
                'submitted_by' => (string) $request->user()->id,
            ]);
        } catch (\Throwable $e) {
            // The unique index caught a second request that raced this one.
            if ($receiptPath) {
                Storage::disk('local')->delete($receiptPath);
            }

            if (! str_contains($e->getMessage(), 'E11000')) {
                throw $e;
            }

            return $this->redirectFailed($order, 'A payment for this is already waiting for the tailor or has been verified.');
        }

        $label = ucfirst($kind);
        $reference = (string) $order->number;

        Notifier::to(
            (string) $order->customer_id,
            'payment',
            "{$label} submitted",
            "Your {$kind} of ".Money::format((int) $payment->amount_sen)." for {$reference} is waiting for the tailor to verify it.",
            (string) $order->id,
        );
        Notifier::toTailors(
            'payment',
            "{$label} to verify",
            "{$request->user()->name} submitted a {$kind} of ".Money::format((int) $payment->amount_sen)." for {$reference}.",
            (string) $order->id,
        );

        return redirect()
            ->route('orders.payment-success', $order)
            ->with('payment', ['kind' => $kind, 'amount' => Money::toRm((int) $payment->amount_sen)]);
    }

    public function verify(Request $request, Payment $payment): RedirectResponse
    {
        $order = Order::with('customer')->findOrFail($payment->order_id);

        $claimed = Payment::query()
            ->where('_id', $payment->getKey())
            ->where('status', Payment::PENDING)
            ->toBase()
            ->update(['$set' => [
                'status' => Payment::VERIFIED,
                'verified_by' => (string) $request->user()->id,
                'verified_at' => new UTCDateTime(now()),
                'updated_at' => new UTCDateTime(now()),
            ]]);

        abort_if($claimed !== 1, 409, 'That payment has already been handled.');

        if ($payment->kind === 'deposit') {
            try {
                $order->transitionTo('deposit_paid', $request->user(), 'Deposit verified');
            } catch (\Throwable $e) {
                // The order was not waiting for a deposit, so the payment goes back to waiting.
                Payment::query()->where('_id', $payment->getKey())->toBase()
                    ->update(['$set' => ['status' => Payment::PENDING, 'verified_by' => null, 'verified_at' => null]]);

                throw $e;
            }
        }

        $label = ucfirst((string) $payment->kind);
        Notifier::to(
            (string) $order->customer_id,
            'payment',
            "{$label} verified",
            "Your {$payment->kind} of ".Money::format((int) $payment->amount_sen).' for '.($order->number ?: 'your order').' was verified.',
            (string) $order->id,
        );

        return back()->with('success', "{$label} verified.");
    }

    public function reject(Request $request, Payment $payment): RedirectResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:255']]);
        $order = Order::findOrFail($payment->order_id);

        $claimed = Payment::query()
            ->where('_id', $payment->getKey())
            ->where('status', Payment::PENDING)
            ->toBase()
            ->update(['$set' => [
                'status' => Payment::REJECTED,
                'note' => $data['reason'],
                'verified_by' => (string) $request->user()->id,
                'verified_at' => new UTCDateTime(now()),
                // Frees the slot so the customer can submit again.
                'active_key' => null,
                'updated_at' => new UTCDateTime(now()),
            ]]);

        abort_if($claimed !== 1, 409, 'That payment has already been handled.');

        Notifier::to(
            (string) $order->customer_id,
            'payment',
            ucfirst((string) $payment->kind).' not accepted',
            'Your '.$payment->kind.' for '.($order->number ?: 'your order').' was not accepted. '.$data['reason'],
            (string) $order->id,
        );

        return back()->with('success', 'Payment rejected.');
    }

    public function receipt(Request $request, Payment $payment): StreamedResponse
    {
        $user = $request->user();
        $order = Order::findOrFail($payment->order_id);
        $allowed = $user->getAttribute('role') === 'tailor' || (string) $order->customer_id === (string) $user->id;

        abort_unless($allowed && filled($payment->receipt_path) && Storage::disk('local')->exists($payment->receipt_path), 404);

        return Storage::disk('local')->response($payment->receipt_path, null, [
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function success(Request $request, Order $order): Response
    {
        $order = $this->customerOrder($request, $order);
        $record = Payment::query()
            ->where('order_id', (string) $order->id)
            ->orderByDesc('created_at')
            ->first();
        $flashed = session('payment');

        return Inertia::render('PaymentSuccess', [
            'order' => OrderFormatter::forCustomer($order),
            'payment' => [
                'kind' => is_array($flashed) ? ($flashed['kind'] ?? $record?->kind) : $record?->kind,
                'amount' => is_array($flashed) ? ($flashed['amount'] ?? self::recordAmount($record)) : self::recordAmount($record),
                'status' => $record?->status,
            ],
        ]);
    }

    public function failed(Request $request, Order $order): Response
    {
        $order = $this->customerOrder($request, $order);

        return Inertia::render('PaymentFailed', [
            'order' => OrderFormatter::forCustomer($order),
            'message' => session('error'),
        ]);
    }

    private function redirectFailed(Order $order, string $message): RedirectResponse
    {
        return redirect()->route('orders.payment-failed', $order)->with('error', $message);
    }

    private static function recordAmount(?Payment $payment): ?float
    {
        return $payment ? Money::toRm((int) $payment->amount_sen) : null;
    }

    /** Which payment the order is waiting for right now, if any. */
    private function kindFor(Order $order): ?string
    {
        return match ($order->status) {
            'accepted' => 'deposit',
            'ready' => 'balance',
            default => null,
        };
    }

    private function livePayment(Order $order, string $kind): ?Payment
    {
        return Payment::query()->where('active_key', $order->id.':'.$kind)->first();
    }

    private function customerOrder(Request $request, Order $order): Order
    {
        abort_if($request->user()?->getAttribute('role') === 'tailor', 403);

        return $request->user()->orders()->with('customer')->findOrFail($order->id);
    }
}
