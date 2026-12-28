<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\OrderAmendment;
use App\Support\Amendments;
use App\Support\Money;
use App\Support\Notifier;
use App\Support\Shop;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;

/** A customer asks to change quantities; the tailor answers. Rules live in App\Support\Amendments. */
class OrderAmendmentController extends Controller
{
    public function store(Request $request, Order $order): RedirectResponse
    {
        Gate::authorize('amend', $order);
        $order = Order::findOrFail((string) $order->id);

        if ($problem = Amendments::problem($order)) {
            return $this->refuse($problem);
        }

        $data = $request->validate([
            'items' => ['required', 'array', 'max:20'],
            'reason' => ['required', 'string', 'max:500'],
        ]);

        ['sizes' => $sizes, 'players' => $players] = Amendments::requested($order, $data['items']);
        $quote = Amendments::quote($order, $sizes, (int) $order->delivery_fee_sen);

        if ($problem = Amendments::belowPaid($order, $quote['total_sen'])) {
            return back()->withErrors(['items' => $problem]);
        }

        if (! Amendments::open($order, $request->user(), $sizes, $players, $data['reason'])) {
            return $this->refuse('The order changed just now. Check it and send your request again.');
        }

        Notifier::toTailors(
            'order',
            'Change requested',
            "{$request->user()->name} asked to change {$order->number}: {$order->total_quantity} to {$quote['total_quantity']} pieces, new total ".Money::format($quote['total_sen']).'.',
            (string) $order->id,
            mail: true,
        );

        return $this->done('Your request has been sent to the shop.');
    }

    /** The tailor agrees, either as asked or with a new due date or delivery fee. */
    public function approve(Request $request, OrderAmendment $amendment): RedirectResponse
    {
        $order = $this->order($amendment, 'decide');
        $today = Shop::today();

        $data = $request->validate([
            'due_date' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:'.$today->toDateString(), 'before_or_equal:'.$today->copy()->addDays((int) config('tailorease.max_lead_days'))->toDateString()],
            'delivery_fee' => ['nullable', 'numeric', 'min:0', 'max:1000'],
        ]);

        $currentDue = $order->due_date?->format('Y-m-d');
        $currentFee = (int) $order->delivery_fee_sen;
        $due = ($data['due_date'] ?? null) ?: $currentDue;
        $fee = $order->fulfilment === 'delivery' && isset($data['delivery_fee']) ? Money::toSen($data['delivery_fee']) : $currentFee;

        if ($due !== $currentDue || $fee !== $currentFee) {
            if ($problem = Amendments::propose($amendment, $request->user(), $fee, $due)) {
                return $this->refuse($problem);
            }

            $this->tellCustomer($order, 'Your change needs your answer', "The shop can make the change to {$order->number}, with new terms. Open the order to accept or decline.");

            return $this->done('Sent to the customer to accept.');
        }

        if ($problem = Amendments::apply($amendment, OrderAmendment::PENDING, $request->user(), $fee, $due)) {
            return $this->refuse($problem);
        }

        $this->tellCustomer($order, 'Change approved', "The shop approved your change to {$order->number}. The order has been updated.");

        return $this->done('Change approved. The order is updated.');
    }

    public function reject(Request $request, OrderAmendment $amendment): RedirectResponse
    {
        $order = $this->order($amendment, 'decide');
        $data = $request->validate(['reason' => ['required', 'string', 'max:255']]);

        if (! Amendments::end($amendment, [OrderAmendment::PENDING], OrderAmendment::REJECTED, $request->user(), $data['reason'])) {
            return $this->refuse('This request has already been answered.');
        }

        $this->tellCustomer($order, 'Change not approved', "The shop could not make your change to {$order->number}: {$data['reason']}. The order stays as it was.");

        return $this->done('Request rejected. The order stays as it was.');
    }

    /** The customer takes the tailor's new terms. */
    public function accept(Request $request, OrderAmendment $amendment): RedirectResponse
    {
        $order = $this->order($amendment, 'amend');
        $proposed = (array) $amendment->proposed;

        if ($amendment->status !== OrderAmendment::AWAITING_CUSTOMER) {
            return $this->refuse('This request has already been answered.');
        }

        $problem = Amendments::apply(
            $amendment,
            OrderAmendment::AWAITING_CUSTOMER,
            $request->user(),
            (int) ($proposed['delivery_fee_sen'] ?? $order->delivery_fee_sen),
            $proposed['due_date'] ?? $order->due_date?->format('Y-m-d'),
        );

        if ($problem) {
            return $this->refuse($problem);
        }

        Notifier::toTailors('order', 'New terms accepted', "{$request->user()->name} accepted the new terms. {$order->number} is updated.", (string) $order->id, mail: true);

        return $this->done('Done. Your order is updated.');
    }

    public function decline(Request $request, OrderAmendment $amendment): RedirectResponse
    {
        $order = $this->order($amendment, 'amend');

        if (! Amendments::end($amendment, [OrderAmendment::AWAITING_CUSTOMER], OrderAmendment::DECLINED, $request->user())) {
            return $this->refuse('This request has already been answered.');
        }

        Notifier::toTailors('order', 'New terms declined', "{$request->user()->name} declined the new terms. {$order->number} stays as it was.", (string) $order->id, mail: true);

        return $this->done('Declined. Your order stays as it was.');
    }

    /** A customer takes back their request; a tailor takes back new terms nobody has answered. */
    public function withdraw(Request $request, OrderAmendment $amendment): RedirectResponse
    {
        $order = $this->order($amendment, 'view');
        $byTailor = $request->user()->isTailor();
        $from = $byTailor ? [OrderAmendment::AWAITING_CUSTOMER] : OrderAmendment::OPEN;

        if (! Amendments::end($amendment, $from, OrderAmendment::WITHDRAWN, $request->user())) {
            return $this->refuse('This request has already been answered.');
        }

        if ($byTailor) {
            $this->tellCustomer($order, 'New terms withdrawn', "The shop withdrew the new terms for {$order->number}. The order stays as it was.");
        } else {
            Notifier::toTailors('order', 'Change request withdrawn', "{$request->user()->name} withdrew the change request for {$order->number}.", (string) $order->id, mail: true);
        }

        return $this->done('Withdrawn. The order stays as it was.');
    }

    private function order(OrderAmendment $amendment, string $ability): Order
    {
        $order = Order::findOrFail($amendment->order_id);
        Gate::authorize($ability, $order);

        return $order;
    }

    private function tellCustomer(Order $order, string $title, string $body): void
    {
        Notifier::to((string) $order->customer_id, 'order', $title, $body, (string) $order->id, mail: true);
    }

    private function done(string $message): RedirectResponse
    {
        Inertia::flash('toast', ['type' => 'success', 'message' => $message]);

        return back();
    }

    private function refuse(string $message): RedirectResponse
    {
        Inertia::flash('toast', ['type' => 'error', 'message' => $message]);

        return back();
    }
}
