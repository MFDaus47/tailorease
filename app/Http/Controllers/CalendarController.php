<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Support\OrderFormatter;
use App\Support\Shop;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** The tailor's month of due dates: what is still in the shop and when it is promised. */
class CalendarController extends Controller
{
    private const OPEN = ['pending', 'accepted', 'deposit_paid', 'in_production', 'quality_check', 'ready'];

    public function index(Request $request): Response
    {
        $month = $request->validate(['month' => ['nullable', 'date_format:Y-m']])['month'] ?? Shop::today()->format('Y-m');
        // Due dates are stored as UTC midnight of the calendar day (see OrderFilters).
        $first = Carbon::createFromFormat('!Y-m', $month, 'UTC');
        $last = $first->copy()->endOfMonth();

        $orders = Order::query()
            ->with('customer')
            ->whereIn('status', self::OPEN)
            ->whereBetween('due_date', [$first, $last])
            ->orderBy('due_date')
            ->get();

        return Inertia::render('WorkloadCalendar', [
            'month' => $month,
            'label' => $first->format('F Y'),
            'previous' => $first->copy()->subMonth()->format('Y-m'),
            'next' => $first->copy()->addMonth()->format('Y-m'),
            // 0 = Monday, so the grid starts the week on a Monday.
            'startOffset' => $first->dayOfWeekIso - 1,
            'daysInMonth' => (int) $first->daysInMonth,
            'orders' => $orders->map(fn (Order $order) => [
                'id' => (string) $order->id,
                'number' => (string) $order->number,
                'name' => $order->order_name ?: OrderFormatter::productSummary($order),
                'customer' => (string) ($order->customer?->name ?? ''),
                'status' => (string) $order->status,
                'dueDate' => (string) $order->due_date?->format('Y-m-d'),
            ])->values()->all(),
        ]);
    }
}
