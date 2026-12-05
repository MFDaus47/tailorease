<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\Payment;
use App\Support\Money;
use App\Support\Notifier;
use App\Support\OrderFormatter;
use App\Support\OrderStatus;
use App\Support\Shop;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Response;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response as InertiaResponse;

class TailorOrderController extends Controller
{
    public function incoming(Request $request): InertiaResponse
    {
        $orders = Order::with('customer')
            ->where('status', 'pending')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (Order $order) => OrderFormatter::forTailor($order))
            ->all();

        return Inertia::render('IncomingOrders', [
            'orders' => $orders,
        ]);
    }

    public function dashboard(Request $request): InertiaResponse
    {
        $orders = Order::with('customer')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (Order $order) => OrderFormatter::forTailor($order))
            ->all();

        return Inertia::render('TailorDashboard', [
            'orders' => $orders,
        ]);
    }

    public function allOrders(Request $request): InertiaResponse
    {
        $orders = Order::with('customer')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (Order $order) => OrderFormatter::forTailor($order))
            ->all();

        return Inertia::render('AllOrders', [
            'orders' => $orders,
        ]);
    }

    public function kanban(): InertiaResponse
    {
        $orders = Order::with('customer')
            ->whereIn('status', ['accepted', 'deposit_paid', 'in_production', 'quality_check', 'ready'])
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (Order $order) => OrderFormatter::forTailor($order))
            ->all();

        return Inertia::render('KanbanBoard', [
            'orders' => $orders,
        ]);
    }

    public function updateStatus(Request $request, Order $order): RedirectResponse
    {
        Gate::authorize('advance', $order);

        $data = $request->validate([
            'status' => ['required', 'string'],
            'override_reason' => ['nullable', 'string', 'max:255'],
        ]);

        $order = Order::with('customer')->findOrFail((string) $order->id);
        $next = $data['status'];

        if (! OrderStatus::canAdvance((string) $order->status, $next)) {
            abort(422, 'That status change is not allowed.');
        }

        // The deposit moves the order when its payment is verified, never by hand.
        if ($next === 'deposit_paid') {
            abort(422, 'Verify the deposit payment to mark the deposit paid.');
        }

        $note = null;

        if ($next === 'completed') {
            $note = $this->completionNote($order, trim((string) ($data['override_reason'] ?? '')));
        }

        $order->transitionTo($next, $request->user(), $note);
        $this->notifyStatus($order);

        return back()->with('success', 'Order status updated.');
    }

    public function export(Request $request): HttpResponse
    {
        $orders = Order::with('customer')
            ->orderByDesc('created_at')
            ->get();

        $csv = fopen('php://temp', 'r+') ?: throw new \RuntimeException('Could not open a temporary file for the export.');

        fputcsv($csv, ['Order ID', 'Customer', 'Email', 'Product', 'Size', 'Quantity', 'Total', 'Deposit', 'Remaining', 'Order Date', 'Due Date', 'Status', 'Notes', 'Phone', 'Organisation', 'Fulfilment', 'Delivery address', 'Delivery fee']);

        foreach ($orders as $order) {
            $customer = $order->customer;
            $nameParts = collect(explode(' ', trim((string) ($customer?->name ?? ''))))->filter()->values();

            $avatar = '??';

            if ($nameParts->count() === 1) {
                $avatar = strtoupper(substr($nameParts->first(), 0, 2));
            } elseif ($nameParts->count() > 1) {
                $avatar = strtoupper(substr($nameParts->get(0), 0, 1).substr($nameParts->get(1), 0, 1));
            }

            $sizes = $order->sizes;

            if (is_array($sizes) && count($sizes) > 0) {
                if (array_is_list($sizes)) {
                    $sizeLabel = implode(', ', array_filter($sizes));
                } else {
                    $sizeLabel = implode(', ', array_map(
                        fn ($size, $quantity) => ((int) $quantity > 1) ? "{$size} x{$quantity}" : (string) $size,
                        array_keys(array_filter($sizes, fn ($quantity) => (int) $quantity > 0)),
                        array_values(array_filter($sizes, fn ($quantity) => (int) $quantity > 0))
                    ));
                }
            } else {
                $sizeLabel = 'N/A';
            }

            fputcsv($csv, [
                (string) ($order->number ?: $order->id),
                $customer?->name ?? 'Unknown Customer',
                $customer?->email ?? '',
                (string) $order->product_name,
                $sizeLabel,
                (int) $order->total_quantity,
                number_format(Money::toRm((int) $order->total_sen), 2, '.', ''),
                number_format(Money::toRm((int) $order->deposit_sen), 2, '.', ''),
                number_format(Money::toRm((int) $order->remaining_balance_sen), 2, '.', ''),
                Shop::format($order->created_at, 'M d, Y'),
                $order->due_date?->format('Y-m-d') ?? '',
                (string) $order->status,
                (string) ($order->notes ?? ''),
                (string) ($customer?->phone ?? ''),
                (string) ($customer?->organisation ?? ''),
                (string) ($order->fulfilment ?: 'pickup'),
                (string) ($order->delivery_address ?? ''),
                number_format(Money::toRm((int) $order->delivery_fee_sen), 2, '.', ''),
            ]);
        }

        rewind($csv);
        $output = stream_get_contents($csv);
        fclose($csv);

        return Response::make($output, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="all-orders-'.Shop::today()->format('Y-m-d').'.csv"',
        ]);
    }

    public function accept(Request $request, Order $order): RedirectResponse
    {
        Gate::authorize('decide', $order);

        $order = Order::with('customer')->findOrFail((string) $order->id);

        // A delivery fee can only be set now, and only on an order that is being delivered.
        $data = $request->validate([
            'delivery_fee' => ['nullable', 'numeric', 'min:0', 'max:1000', Rule::prohibitedIf($order->fulfilment !== 'delivery')],
        ]);

        if ($order->status !== 'pending') {
            abort(409, 'Only pending orders can be accepted.');
        }

        $fee = filled($data['delivery_fee'] ?? null) ? Money::toSen($data['delivery_fee']) : 0;
        $extra = $fee > 0 ? [
            'delivery_fee_sen' => $fee,
            'total_sen' => (int) $order->total_sen + $fee,
            'remaining_balance_sen' => (int) $order->remaining_balance_sen + $fee,
        ] : [];

        $order->transitionTo('accepted', $request->user(), $fee > 0 ? 'Delivery fee '.Money::format($fee).' added' : null, $extra);
        $this->notifyStatus($order);

        return back()->with('success', 'Order accepted.');
    }

    public function reject(Request $request, Order $order): RedirectResponse
    {
        Gate::authorize('decide', $order);

        $data = $request->validate([
            'reason' => ['required', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $order = Order::with('customer')->findOrFail((string) $order->id);

        if ($order->status !== 'pending') {
            abort(409, 'Only pending orders can be rejected.');
        }

        $reason = trim($data['reason'].(filled($data['notes'] ?? null) ? ' — '.$data['notes'] : ''));

        $order->transitionTo('rejected', $request->user(), $reason, ['rejection_reason' => $reason]);
        $this->notifyStatus($order, $reason);

        return back()->with('success', 'Order rejected.');
    }

    /**
     * An order is completed once verified payments cover its total. Short of that, a tailor
     * must give a reason, and the reason goes into the order's history.
     */
    private function completionNote(Order $order, string $overrideReason): ?string
    {
        $paid = (int) Payment::query()
            ->where('order_id', (string) $order->id)
            ->where('status', Payment::VERIFIED)
            ->sum('amount_sen');
        $total = (int) $order->total_sen;

        if ($paid >= $total) {
            return null;
        }

        if ($overrideReason === '') {
            throw ValidationException::withMessages([
                'override_reason' => 'Verified payments are '.Money::format($paid).' of '.Money::format($total).'. Verify the balance, or give a reason to complete without it.',
            ]);
        }

        return 'Completed without full verified payment ('.Money::format($paid).' of '.Money::format($total).'): '.$overrideReason;
    }

    private function notifyStatus(Order $order, ?string $reason = null): void
    {
        $status = str_replace('_', ' ', (string) $order->status);
        $reference = (string) ($order->number ?: 'Your order');
        $body = $reason
            ? "{$reference} was rejected. {$reason}"
            : "{$reference} is now {$status}.";

        Notifier::to(
            (string) $order->customer_id,
            'order',
            'Order '.$status,
            $body,
            (string) $order->id,
            // Accepted, rejected, ready and completed are worth an email; the production steps in between are not.
            mail: in_array((string) $order->status, ['accepted', 'rejected', 'ready', 'completed'], true),
        );
    }
}
