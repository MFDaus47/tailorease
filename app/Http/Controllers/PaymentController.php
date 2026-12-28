<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\Payment;
use App\Support\ChipPayments;
use App\Support\Money;
use App\Support\Notifier;
use App\Support\OrderFormatter;
use App\Support\PaymentFormatter;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use MongoDB\BSON\UTCDateTime;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;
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

        // A verified payment keeps its slot, and a paid balance leaves nothing to ask for.
        if ($kind && ($pending?->status === Payment::VERIFIED || $this->amountFor($order, $kind) <= 0)) {
            $kind = $pending = null;
        }

        return Inertia::render('Checkout', [
            'order' => OrderFormatter::forCustomer($order),
            'kind' => $kind,
            'amount' => $kind ? Money::toRm($this->amountFor($order, $kind)) : 0,
            'methods' => config('payment.methods'),
            // Null where the shop has not filled it in, so the page can say so.
            'instructions' => array_map(fn (mixed $value) => filled($value) ? $value : null, config('payment.instructions')),
            'pending' => $pending ? PaymentFormatter::present($pending) : null,
            'chipEnabled' => ChipPayments::enabled(),
            // Where to send a customer who left CHIP's page before paying.
            'chipUrl' => $pending?->method === 'chip' ? $pending->chip_checkout_url : null,
        ]);
    }

    /** Starts an online payment: saves it as pending, then sends the customer to CHIP to pay. */
    public function chip(Request $request, Order $order): RedirectResponse|SymfonyResponse
    {
        $order = $this->customerOrder($request, $order);
        $kind = $this->kindFor($order);

        if (! ChipPayments::enabled() || ! $kind) {
            return $this->redirectFailed($order, 'Online payment is not available for this order right now.');
        }

        if ($problem = $this->problem($order, $kind)) {
            return $this->redirectFailed($order, $problem);
        }

        try {
            $payment = Payment::create([
                'order_id' => (string) $order->id,
                'kind' => $kind,
                'method' => 'chip',
                'amount_sen' => $this->amountFor($order, $kind),
                'status' => Payment::PENDING,
                'submitted_by' => (string) $request->user()->id,
            ]);
        } catch (\Throwable $e) {
            if (! str_contains($e->getMessage(), 'E11000')) {
                throw $e;
            }

            return $this->redirectFailed($order, 'A payment for this is already waiting or has been verified.');
        }

        try {
            ChipPayments::start($payment, $order);
        } catch (\Throwable $e) {
            $payment->delete();
            Log::error('chip.start_failed', ['order_id' => (string) $order->id, 'error' => $e->getMessage()]);

            return $this->redirectFailed($order, 'We could not reach CHIP. Please try again, or pay another way.');
        }

        return Inertia::location((string) $payment->chip_checkout_url);
    }

    /** Where CHIP sends the customer back. Asks CHIP, then shows how the payment ended up. */
    public function chipReturn(Request $request, Order $order): RedirectResponse
    {
        $order = $this->customerOrder($request, $order);
        $payment = Payment::query()->where('order_id', (string) $order->id)->where('method', 'chip')->orderByDesc('created_at')->first();

        if (! $payment) {
            return redirect()->route('orders.checkout', $order);
        }

        if ($payment->status === Payment::PENDING) {
            ChipPayments::sync($payment);
            $payment->refresh();
        }

        if ($payment->status === Payment::VERIFIED) {
            return redirect()->route('orders.payment-success', $order)
                ->with('payment', ['kind' => $payment->kind, 'amount' => Money::toRm((int) $payment->amount_sen)]);
        }

        if ($payment->status === Payment::REJECTED) {
            return $this->redirectFailed($order, 'The online payment was not completed.');
        }

        Inertia::flash('toast', ['type' => 'info', 'message' => 'CHIP has not confirmed your payment yet. Check again in a moment.']);

        return redirect()->route('orders.checkout', $order);
    }

    /** Lets a customer drop an unfinished online payment so they can pay another way. */
    public function chipCancel(Request $request, Order $order): RedirectResponse
    {
        $order = $this->customerOrder($request, $order);
        $payment = Payment::query()->where('order_id', (string) $order->id)->where('method', 'chip')->where('status', Payment::PENDING)->first();

        if ($payment) {
            // One last look: they may have paid just now.
            ChipPayments::sync($payment);

            if ($payment->fresh()?->status === Payment::PENDING) {
                ChipPayments::reject($payment, 'Cancelled by the customer.');
            }
        }

        return redirect()->route('orders.checkout', $order);
    }

    /**
     * A tailor at the counter asks for a QR the customer, or whoever is collecting, can scan
     * and pay. It is an ordinary CHIP payment for what the order is waiting for.
     */
    public function qr(Request $request, Order $order): RedirectResponse
    {
        Gate::authorize('recordPayment', $order);
        $order = Order::with('customer')->findOrFail((string) $order->id);
        $kind = $this->kindFor($order);

        if (! ChipPayments::enabled() || ! $kind) {
            return $this->toastError('Online payment is not available for this order right now.');
        }

        $live = $this->livePayment($order, $kind);

        if ($live?->method === 'chip' && $live->status === Payment::PENDING) {
            ChipPayments::sync($live);

            // Still open (or just paid): the page shows it. Only an expired one is replaced.
            if ($live->fresh()?->status !== Payment::REJECTED) {
                return back();
            }
        }

        if ($problem = $this->problem($order, $kind)) {
            return $this->toastError($problem);
        }

        try {
            $payment = Payment::create([
                'order_id' => (string) $order->id,
                'kind' => $kind,
                'method' => 'chip',
                'amount_sen' => $this->amountFor($order, $kind),
                'status' => Payment::PENDING,
                'submitted_by' => (string) $request->user()->id,
            ]);
        } catch (\Throwable $e) {
            if (! str_contains($e->getMessage(), 'E11000')) {
                throw $e;
            }

            return $this->toastError('A payment for this is already waiting or has been verified.');
        }

        try {
            ChipPayments::start($payment, $order, route('pay.done'));
        } catch (\Throwable $e) {
            $payment->delete();
            Log::error('chip.start_failed', ['order_id' => (string) $order->id, 'error' => $e->getMessage()]);

            return $this->toastError('We could not reach CHIP. Try again, or take cash.');
        }

        return back();
    }

    /** Asks CHIP whether the QR on screen has been paid. */
    public function qrCheck(Order $order): RedirectResponse
    {
        Gate::authorize('recordPayment', $order);

        if ($payment = $this->pendingChip($order)) {
            ChipPayments::sync($payment);
        }

        return back();
    }

    /** Drops an unpaid QR, so the money can be taken another way. */
    public function qrCancel(Order $order): RedirectResponse
    {
        Gate::authorize('recordPayment', $order);

        if ($payment = $this->pendingChip($order)) {
            ChipPayments::sync($payment);

            if ($payment->fresh()?->status === Payment::PENDING) {
                ChipPayments::cancel($payment);
                ChipPayments::reject($payment, 'Cancelled at the counter.');
            }
        }

        return back();
    }

    private function pendingChip(Order $order): ?Payment
    {
        return Payment::query()->where('order_id', (string) $order->id)->where('method', 'chip')->where('status', Payment::PENDING)->first();
    }

    private function toastError(string $message): RedirectResponse
    {
        Inertia::flash('toast', ['type' => 'error', 'message' => $message]);

        return back();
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

        if ($problem = $this->problem($order, $kind)) {
            return $this->redirectFailed($order, $problem);
        }

        $receiptPath = $request->file('receipt')?->store('payment-receipts', 'local');

        try {
            $payment = Payment::create([
                'order_id' => (string) $order->id,
                'kind' => $kind,
                'method' => $data['method'],
                // Always the server's figure. The customer cannot choose what they owe.
                'amount_sen' => $this->amountFor($order, $kind),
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

    /**
     * A tailor records money handed over at the shop. It counts at once.
     */
    public function record(Request $request, Order $order): RedirectResponse
    {
        Gate::authorize('recordPayment', $order);
        $kind = $request->validate(['kind' => ['required', 'in:deposit,balance']])['kind'];
        $order = Order::with('customer')->findOrFail((string) $order->id);

        if ($problem = $this->problem($order, $kind)) {
            return $this->refuse($problem);
        }

        try {
            $payment = Payment::create([
                'order_id' => (string) $order->id,
                'kind' => $kind,
                'method' => 'cash',
                'amount_sen' => $this->amountFor($order, $kind),
                'status' => Payment::VERIFIED,
                'submitted_by' => (string) $request->user()->id,
                'verified_by' => (string) $request->user()->id,
                'verified_at' => now(),
            ]);
        } catch (\Throwable $e) {
            if (! str_contains($e->getMessage(), 'E11000')) {
                throw $e;
            }

            return $this->refuse('A payment for this is already waiting or has been verified.');
        }

        if ($kind === 'deposit') {
            try {
                $order->transitionTo('deposit_paid', $request->user(), 'Deposit received in cash');
            } catch (\Throwable $e) {
                $payment->delete();

                throw $e;
            }
        }

        $label = ucfirst($kind);
        Notifier::to(
            (string) $order->customer_id,
            'payment',
            "{$label} received",
            "Your {$kind} of ".Money::format((int) $payment->amount_sen).' for '.($order->number ?: 'your order').' was received in cash.',
            (string) $order->id,
            mail: true,
        );

        return back()->with('success', "{$label} recorded.");
    }

    /**
     * Every payment still waiting for a tailor, oldest first.
     */
    public function index(): Response
    {
        $payments = Payment::query()->awaitingTailor()->orderBy('created_at')->get();
        $orders = Order::with('customer')->whereIn('_id', $payments->pluck('order_id')->all())->get()->keyBy(fn (Order $order) => (string) $order->id);

        return Inertia::render('PaymentsToVerify', [
            'payments' => $payments
                ->filter(fn (Payment $payment) => $orders->has((string) $payment->order_id))
                ->map(function (Payment $payment) use ($orders) {
                    $order = $orders[(string) $payment->order_id];

                    return [
                        ...PaymentFormatter::present($payment),
                        'orderId' => (string) $order->id,
                        'orderNumber' => (string) $order->number,
                        'customer' => $order->customer?->name ?? 'Unknown Customer',
                    ];
                })
                ->values()
                ->all(),
        ]);
    }

    public function verify(Request $request, Payment $payment): RedirectResponse
    {
        Gate::authorize('verify', $payment);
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

        Log::info('payment.verified', ['payment_id' => (string) $payment->id, 'order_id' => (string) $order->id, 'kind' => $payment->kind, 'amount_sen' => (int) $payment->amount_sen, 'by' => (string) $request->user()->id]);

        $label = ucfirst((string) $payment->kind);
        Notifier::to(
            (string) $order->customer_id,
            'payment',
            "{$label} verified",
            "Your {$payment->kind} of ".Money::format((int) $payment->amount_sen).' for '.($order->number ?: 'your order').' was verified.',
            (string) $order->id,
            mail: true,
        );

        return back()->with('success', "{$label} verified.");
    }

    public function reject(Request $request, Payment $payment): RedirectResponse
    {
        Gate::authorize('verify', $payment);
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

        Log::info('payment.rejected', ['payment_id' => (string) $payment->id, 'order_id' => (string) $order->id, 'kind' => $payment->kind, 'by' => (string) $request->user()->id]);

        Notifier::to(
            (string) $order->customer_id,
            'payment',
            ucfirst((string) $payment->kind).' not accepted',
            'Your '.$payment->kind.' for '.($order->number ?: 'your order').' was not accepted. '.$data['reason'],
            (string) $order->id,
            mail: true,
        );

        return back()->with('success', 'Payment rejected.');
    }

    public function receipt(Request $request, Payment $payment): StreamedResponse
    {
        Gate::authorize('viewReceipt', $payment);

        abort_unless(filled($payment->receipt_path) && Storage::disk('local')->exists($payment->receipt_path), 404);

        return Storage::disk('local')->response($payment->receipt_path, null, [
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function success(Request $request, Order $order): Response|RedirectResponse
    {
        $order = $this->customerOrder($request, $order);
        $record = Payment::query()
            ->where('order_id', (string) $order->id)
            ->orderByDesc('created_at')
            ->first();

        if (! $record || $record->status === Payment::REJECTED) {
            return redirect()->route('order-tracking', $order);
        }

        $flashed = session('payment');

        return Inertia::render('PaymentSuccess', [
            'order' => OrderFormatter::forCustomer($order),
            'payment' => [
                'kind' => is_array($flashed) ? ($flashed['kind'] ?? $record->kind) : $record->kind,
                'amount' => is_array($flashed) ? ($flashed['amount'] ?? self::recordAmount($record)) : self::recordAmount($record),
                'status' => $record->status,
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

    /** A rule the tailor ran into: say so on the page they are on. */
    private function refuse(string $message): RedirectResponse
    {
        Inertia::flash('toast', ['type' => 'error', 'message' => $message]);

        return back();
    }

    private function redirectFailed(Order $order, string $message): RedirectResponse
    {
        return redirect()->route('orders.payment-failed', $order)->with('error', $message);
    }

    private static function recordAmount(Payment $payment): float
    {
        return Money::toRm((int) $payment->amount_sen);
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

    /**
     * What the customer owes for this kind: the deposit, or the total less what a tailor
     * has verified so far. Never negative.
     */
    private function amountFor(Order $order, string $kind): int
    {
        if ($kind === 'deposit') {
            return (int) $order->deposit_sen;
        }

        $verified = (int) Payment::query()
            ->where('order_id', (string) $order->id)
            ->where('status', Payment::VERIFIED)
            ->sum('amount_sen');

        return max((int) $order->total_sen - $verified, 0);
    }

    /** Why a payment of this kind cannot be taken right now, or null when it can. */
    private function problem(Order $order, string $kind): ?string
    {
        if ($kind === 'deposit' && $order->status !== 'accepted') {
            return 'The deposit can be paid after the tailor accepts the order.';
        }

        if ($kind === 'balance' && $order->status !== 'ready') {
            return 'The balance can be paid when the order is ready.';
        }

        if ($this->livePayment($order, $kind)) {
            return 'A payment for this is already waiting for the tailor or has been verified.';
        }

        if ($this->amountFor($order, $kind) <= 0) {
            return 'Nothing is left to pay on this order.';
        }

        return null;
    }

    private function livePayment(Order $order, string $kind): ?Payment
    {
        return Payment::query()->where('active_key', $order->id.':'.$kind)->first();
    }

    private function customerOrder(Request $request, Order $order): Order
    {
        Gate::authorize('pay', $order);

        return Order::with('customer')->findOrFail((string) $order->id);
    }
}
