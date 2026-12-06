<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Support\Money;
use App\Support\Notifier;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;

/** The tailor says the refund of a cancelled order has been paid back (bank, DuitNow or cash). The money itself moves outside the app. */
class OrderRefundController extends Controller
{
    public function __invoke(Request $request, Order $order): RedirectResponse
    {
        Gate::authorize('recordPayment', $order);

        // One conditional update, so two tailors pressing the button cannot both record it.
        $done = Order::query()
            ->whereKey((string) $order->id)
            ->where('status', 'cancelled')
            ->where('refund_due_sen', '>', 0)
            ->whereNull('refunded_at')
            ->update(['refunded_at' => now(), 'refunded_by' => (string) $request->user()->id]);

        if (! $done) {
            Inertia::flash('toast', ['type' => 'error', 'message' => 'There is no refund waiting to be marked as paid on this order.']);

            return back();
        }

        $order = Order::findOrFail((string) $order->id);
        Notifier::to(
            (string) $order->customer_id,
            'payment',
            'Refund sent',
            'Your refund of '.Money::format((int) $order->refund_due_sen).' for '.($order->number ?: 'your order').' has been paid back.',
            (string) $order->id,
            mail: true,
        );
        Inertia::flash('toast', ['type' => 'success', 'message' => 'Refund marked as paid.']);

        return back();
    }
}
