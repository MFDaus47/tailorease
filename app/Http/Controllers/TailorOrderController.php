<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\OrderAmendment;
use App\Models\Payment;
use App\Support\Amendments;
use App\Support\Money;
use App\Support\Notifier;
use App\Support\OrderCsv;
use App\Support\OrderFilters;
use App\Support\OrderFormatter;
use App\Support\OrderStatus;
use App\Support\PaymentFormatter;
use App\Support\Shop;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Response;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response as InertiaResponse;
use MongoDB\Laravel\Connection;
use Symfony\Component\HttpFoundation\StreamedResponse;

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
            'orders' => OrderFormatter::withDesigns($orders),
        ]);
    }

    /**
     * @param  Builder<Order>  $orders
     * @return array<int, array<string, mixed>>
     */
    private function present(Builder $orders): array
    {
        return $orders->get()->map(fn (Order $order) => OrderFormatter::forTailor($order))->values()->all();
    }

    /** The counter's day: what needs a decision, what is late, what is due, who owes. Each list is bounded. */
    public function dashboard(Request $request): InertiaResponse
    {
        $today = Shop::today()->toDateString();
        $day = fn (string $ymd) => Carbon::createFromFormat('Y-m-d', $ymd, 'UTC')->startOfDay();
        // A new order is listed once, under "needs your decision", not again as late.
        $active = fn () => Order::with('customer')->whereNotIn('status', [...OrderStatus::FINISHED, 'pending']);

        $payments = Payment::query()->awaitingTailor()->orderBy('created_at')->limit(10)->get();
        $paymentOrders = Order::with('customer')->whereIn('_id', $payments->pluck('order_id')->all())->get()->keyBy(fn (Order $order) => (string) $order->id);

        // An open request holds its order back, so it is listed until the shop answers.
        $changes = OrderAmendment::query()->where('status', OrderAmendment::PENDING)->orderBy('created_at')->limit(20)->pluck('order_id')->all();
        $ready = collect($this->present(Order::with('customer')->where('status', 'ready')->orderBy('due_date')->limit(30)));

        return Inertia::render('TailorDashboard', [
            'decide' => $this->present(Order::with('customer')->where('status', 'pending')->orderBy('created_at')->limit(20)),
            'payments' => $payments
                ->filter(fn (Payment $payment) => $paymentOrders->has((string) $payment->order_id))
                ->map(fn (Payment $payment) => [
                    ...PaymentFormatter::present($payment),
                    'orderId' => (string) $payment->order_id,
                    'orderNumber' => (string) $paymentOrders[(string) $payment->order_id]->number,
                    'customer' => $paymentOrders[(string) $payment->order_id]->customer?->name ?? 'Unknown Customer',
                ])
                ->values()
                ->all(),
            'paymentsTotal' => Payment::query()->awaitingTailor()->count(),
            'overdue' => $this->present($active()->where('due_date', '<', $day($today))->orderBy('due_date')->limit(30)),
            'dueSoon' => $this->present($active()->where('due_date', '>=', $day($today))->where('due_date', '<=', $day(Carbon::parse($today)->addDays(7)->toDateString()))->orderBy('due_date')->limit(30)),
            'changes' => $this->present(Order::with('customer')->whereIn('_id', $changes)->orderBy('due_date')),
            'parcels' => $ready
                ->filter(fn (array $order) => $order['fulfilment'] === 'delivery' && $order['dispatchedAt'] === null && $order['owed'] <= 0)
                ->values()
                ->all(),
            'owed' => $ready->filter(fn (array $order) => $order['owed'] > 0)->values()->all(),
            // Cancelled orders where the shop said "refund" and has not sent the money yet.
            'refunds' => Order::with('customer')->where('status', 'cancelled')->where('refund_due_sen', '>', 0)->whereNull('refunded_at')
                ->orderBy('updated_at')->limit(30)->get()
                ->map(fn (Order $order) => ['refundDue' => Money::toRm((int) $order->refund_due_sen), ...OrderFormatter::forTailor($order)])
                ->values()->all(),
            'stats' => $this->dashboardStats(),
        ]);
    }

    public function allOrders(Request $request): InertiaResponse
    {
        $filters = OrderFilters::fromRequest($request);
        $orders = $filters->apply(Order::with('customer'))
            ->orderByDesc('created_at')
            ->paginate(OrderFilters::PER_PAGE)
            ->withQueryString();

        return Inertia::render('AllOrders', [
            'orders' => $orders->getCollection()->map(fn (Order $order) => OrderFormatter::forTailor($order))->values()->all(),
            'pagination' => OrderFilters::pageInfo($orders),
            'filters' => $filters->toArray(),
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
            return $this->refuse('That status change is not allowed.');
        }

        if ((string) $order->status === 'pending') {
            return $this->refuse('Use Accept or Reject for a new order.');
        }

        // The deposit moves the order when its payment is verified, never by hand.
        if ($next === 'deposit_paid') {
            return $this->refuse('Verify the deposit payment to mark the deposit paid.');
        }

        if (filled($order->open_amendment_id) && in_array($next, Amendments::BLOCKED_MOVES, true)) {
            return $this->refuse('Answer the change request on this order first.');
        }

        $note = null;

        if ($next === 'completed') {
            $note = $this->completionNote($order, trim((string) ($data['override_reason'] ?? '')));
        }

        $order->transitionTo($next, $request->user(), $note);
        $this->notifyStatus($order);

        return back()->with('success', 'Order status updated.');
    }

    public function export(Request $request): StreamedResponse
    {
        $filters = OrderFilters::fromRequest($request);

        return Response::streamDownload(function () use ($filters) {
            $out = fopen('php://output', 'w') ?: throw new \RuntimeException('Could not open the export stream.');
            OrderCsv::write($out, $filters->apply(Order::query()));
            fclose($out);
        }, 'all-orders-'.Shop::today()->format('Y-m-d').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * @param  \Traversable<int, mixed>  $cursor
     * @return list<array<string, mixed>>
     */
    private function rows(\Traversable $cursor): array
    {
        return array_map(
            fn (mixed $row) => $row instanceof \ArrayObject ? $row->getArrayCopy() : (array) $row,
            iterator_to_array($cursor, false),
        );
    }

    /**
     * Counts and revenue worked out by the database, so the dashboard does not load every order.
     *
     * @return array<string, mixed>
     */
    private function dashboardStats(): array
    {
        /** @var Connection $connection */
        $connection = DB::connection('mongodb');
        $orders = $connection->getCollection('orders');
        // Inside a transaction (as in the tests) a read has to join its session to see the rows.
        $options = ['session' => $connection->getSession()];

        $byStatus = collect($this->rows($orders->aggregate([
            ['$group' => ['_id' => '$status', 'count' => ['$sum' => 1], 'sen' => ['$sum' => '$total_sen']]],
        ], $options)))->map(fn ($row) => ['_id' => $row['_id'], 'count' => (int) $row['count'], 'sen' => (int) $row['sen']]);

        $counted = $byStatus->reject(fn ($row) => in_array($row['_id'], ['rejected', 'cancelled'], true));

        $months = collect($this->rows($orders->aggregate([
            ['$match' => ['status' => ['$nin' => ['rejected', 'cancelled']]]],
            ['$group' => [
                '_id' => ['$dateToString' => ['format' => '%Y-%m', 'date' => '$created_at', 'timezone' => Shop::timezone()]],
                'sen' => ['$sum' => '$total_sen'],
            ]],
            ['$sort' => ['_id' => 1]],
        ], $options)))
            ->map(fn ($row) => [
                'key' => (string) $row['_id'],
                'label' => Carbon::createFromFormat('!Y-m', (string) $row['_id'])->format('M'),
                'revenue' => Money::toRm((int) $row['sen']),
            ])
            ->take(-6)
            ->values()
            ->all();

        return [
            'total' => (int) $byStatus->sum('count'),
            'revenue' => Money::toRm((int) $counted->sum('sen')),
            'statusCounts' => $byStatus->mapWithKeys(fn ($row) => [(string) $row['_id'] => (int) $row['count']])->all(),
            'months' => $months,
        ];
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
            return $this->refuse('This order has already been decided.');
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
            return $this->refuse('This order has already been decided.');
        }

        // "Other" only sorts the choice in the dialog. The customer reads the tailor's own words.
        $reason = collect([$data['reason'], $data['notes'] ?? null])
            ->filter()
            ->reject(fn (string $part) => $part === 'Other' && filled($data['notes'] ?? null))
            ->implode(' — ');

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

    /** A rule the tailor ran into: say so on the page they are on, not on an error page. */
    private function refuse(string $message): RedirectResponse
    {
        Inertia::flash('toast', ['type' => 'error', 'message' => $message]);

        return back();
    }

    private function notifyStatus(Order $order, ?string $reason = null): void
    {
        $status = str_replace('_', ' ', (string) $order->status);
        $reference = (string) ($order->number ?: 'Your order');
        $body = $reason
            ? "{$reference} was rejected. {$reason}"
            : "{$reference} is now {$status}.";

        if ($order->status === 'ready') {
            $body = $order->fulfilment === 'delivery'
                ? "{$reference} is ready. Pay any balance so the shop can send it."
                : "{$reference} is ready to collect. Your pickup code is {$order->pickup_code}.";
        }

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
