<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\Payment;
use App\Support\Money;
use App\Support\Notifier;
use App\Support\OrderFormatter;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class PaymentController extends Controller
{
    public function checkout(Request $request, Order $order): Response
    {
        $order = $this->customerOrder($request, $order);

        return Inertia::render('Checkout', [
            'order' => OrderFormatter::forCustomer($order),
        ]);
    }

    public function store(Request $request, Order $order): RedirectResponse
    {
        $order = $this->customerOrder($request, $order);
        $kind = $request->validate([
            'kind' => ['required', 'in:deposit,balance'],
        ])['kind'];

        if ($kind === 'deposit' && $order->status !== 'accepted') {
            return redirect()
                ->route('orders.payment-failed', $order)
                ->with('error', 'The deposit can be recorded after the tailor accepts the order.');
        }

        if ($kind === 'balance' && $order->status !== 'ready') {
            return redirect()
                ->route('orders.payment-failed', $order)
                ->with('error', 'The balance can be recorded when the order is ready.');
        }

        $amountSen = $kind === 'deposit' ? (int) $order->deposit_sen : (int) $order->remaining_balance_sen;

        // Move the order first. A second request for the same deposit finds it already moved and stops here.
        if ($kind === 'deposit') {
            $order->transitionTo('deposit_paid', $request->user(), 'Deposit recorded');
        }

        Payment::create([
            'order_id' => (string) $order->id,
            'amount_sen' => $amountSen,
            'kind' => $kind,
            'recorded_by' => (string) $request->user()->id,
        ]);

        $label = $kind === 'deposit' ? 'Deposit' : 'Balance';
        $reference = (string) $order->number;
        Notifier::to(
            (string) $order->customer_id,
            'payment',
            "{$label} recorded",
            "{$label} of ".Money::format($amountSen)." was recorded for {$reference}.",
            (string) $order->id,
        );
        Notifier::toTailors(
            'payment',
            "{$label} recorded",
            "{$label} recorded for {$reference}.",
            (string) $order->id,
        );

        return redirect()
            ->route('orders.payment-success', $order)
            ->with('payment', [
                'kind' => $kind,
                'amount' => Money::toRm($amountSen),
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

    private static function recordAmount(?Payment $payment): ?float
    {
        return $payment ? Money::toRm((int) $payment->amount_sen) : null;
    }

    private function customerOrder(Request $request, Order $order): Order
    {
        abort_if($request->user()?->getAttribute('role') === 'tailor', 403);

        return $request->user()->orders()->with('customer')->findOrFail($order->id);
    }
}
