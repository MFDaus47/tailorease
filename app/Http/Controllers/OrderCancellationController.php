<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\Payment;
use App\Support\Amendments;
use App\Support\ChipPayments;
use App\Support\Money;
use App\Support\Notifier;
use App\Support\OrderStatus;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Cancelling an order. A customer can do it for their own order until they have paid;
 * the tailor can stop any order still in progress. Once money has been verified, the
 * tailor says what happens to it: refund it, or keep it. The order records the figure.
 */
class OrderCancellationController extends Controller
{
    public function __invoke(Request $request, Order $order): RedirectResponse
    {
        Gate::authorize('cancel', $order);

        $byTailor = $request->user()->isTailor();
        $order = Order::findOrFail((string) $order->id);

        abort_unless(OrderStatus::canCancel((string) $order->status, $byTailor), 409, 'This order can no longer be cancelled.');

        $data = $request->validate([
            'reason' => ['required', 'string', 'max:255'],
            'settlement' => ['nullable', 'in:refund,forfeit'],
        ]);

        $paid = (int) Payment::query()
            ->where('order_id', (string) $order->id)
            ->where('status', Payment::VERIFIED)
            ->sum('amount_sen');

        if ($paid > 0 && empty($data['settlement'])) {
            throw ValidationException::withMessages([
                'settlement' => 'Verified payments of '.Money::format($paid).' were taken. Choose whether to refund them or keep them.',
            ]);
        }

        $refund = $paid > 0 && ($data['settlement'] ?? null) === 'refund' ? $paid : 0;
        $role = $byTailor ? 'tailor' : 'customer';

        $order->transitionTo('cancelled', $request->user(), $data['reason'], [
            'cancellation_reason' => $data['reason'],
            'cancelled_by' => $role,
            'refund_due_sen' => $refund,
            'forfeited_sen' => $paid - $refund,
            'open_amendment_id' => null,
        ]);

        Amendments::closeFor($order);

        // A payment still waiting for the tailor will never be needed.
        foreach (Payment::query()->where('order_id', (string) $order->id)->where('status', Payment::PENDING)->get() as $payment) {
            $payment->update(['status' => Payment::REJECTED, 'note' => 'Order cancelled']);

            // The checkout page, or the QR at the counter, may still be open on somebody's phone.
            if ($payment->method === 'chip' && filled($payment->chip_purchase_id)) {
                ChipPayments::cancel($payment);
            }
        }

        $this->notify($order, $role, $data['reason'], $refund, $paid - $refund);

        return back()->with('success', 'Order cancelled.');
    }

    private function notify(Order $order, string $role, string $reason, int $refund, int $kept): void
    {
        $reference = (string) ($order->number ?: 'Your order');
        $reason = Str::finish(trim($reason), '.');

        if ($role === 'customer') {
            Notifier::toTailors('order', 'Order cancelled', "{$reference} was cancelled by the customer. {$reason}", (string) $order->id, mail: true);

            return;
        }

        $money = match (true) {
            $refund > 0 => ' Your payment of '.Money::format($refund).' will be refunded.',
            $kept > 0 => ' The payment of '.Money::format($kept).' is kept by the shop.',
            default => '',
        };

        Notifier::to((string) $order->customer_id, 'order', 'Order cancelled', "{$reference} was cancelled by the shop. {$reason}{$money}", (string) $order->id, mail: true);
    }
}
