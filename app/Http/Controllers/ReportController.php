<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Support\Money;
use App\Support\Shop;
use Carbon\Carbon;
use Inertia\Inertia;
use Inertia\Response;

class ReportController extends Controller
{
    public function index(): Response
    {
        // Months are Malaysian months. The first one starts at its local midnight.
        $start = Shop::today()->startOfMonth()->subMonths(11);
        $orders = Order::query()
            ->where('created_at', '>=', $start->copy()->utc())
            ->get();

        $months = [];
        $products = [];

        for ($i = 0; $i < 12; $i++) {
            $month = (clone $start)->addMonths($i);
            $key = $month->format('Y-m');
            $months[$key] = [
                'key' => $key,
                'month' => $month->format('M'),
                'year' => (int) $month->format('Y'),
                'revenue_sen' => 0,
                'orders' => 0,
                'completed' => 0,
                'rejected' => 0,
            ];
        }

        foreach ($orders as $order) {
            $created = $order->created_at instanceof Carbon ? $order->created_at : Carbon::parse($order->created_at);
            $key = Shop::local($created)?->format('Y-m');

            if ($key === null || ! isset($months[$key])) {
                continue;
            }

            $months[$key]['orders']++;

            if (! in_array($order->status, ['rejected', 'cancelled'], true)) {
                $months[$key]['revenue_sen'] += (int) $order->total_sen;
            }

            if ($order->status === 'completed') {
                $months[$key]['completed']++;
            }

            if ($order->status === 'rejected') {
                $months[$key]['rejected']++;
            }

            $items = is_array($order->items) && count($order->items) > 0
                ? $order->items
                : [[
                    'product_name' => $order->product_name,
                    'total_quantity' => $order->total_quantity,
                    'subtotal_sen' => $order->total_sen,
                ]];

            foreach ($items as $item) {
                $name = (string) ($item['product_name'] ?? 'Unknown');
                $products[$key][$name]['name'] = $name;
                $products[$key][$name]['orders'] = ($products[$key][$name]['orders'] ?? 0) + (int) ($item['total_quantity'] ?? 1);
                $products[$key][$name]['revenue_sen'] = ($products[$key][$name]['revenue_sen'] ?? 0) + (int) ($item['subtotal_sen'] ?? 0);
            }
        }

        $productMonths = [];

        foreach ($products as $key => $rows) {
            foreach ($rows as $row) {
                $productMonths[] = [
                    'key' => $key,
                    'name' => $row['name'],
                    'orders' => $row['orders'],
                    'revenue' => Money::toRm((int) $row['revenue_sen']),
                ];
            }
        }

        return Inertia::render('Reports', [
            'months' => array_map(
                fn (array $month) => ['revenue' => Money::toRm($month['revenue_sen'])] + array_diff_key($month, ['revenue_sen' => 1]),
                array_values($months),
            ),
            'productMonths' => $productMonths,
        ]);
    }
}
