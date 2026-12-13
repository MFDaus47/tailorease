<?php

namespace App\Support;

use App\Models\Order;
use App\Models\Payment;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * The orders export: one row for each product on an order. Order-wide money (total, deposit,
 * paid, outstanding, delivery fee) sits on the first row of an order only, so a column
 * adds up correctly in a spreadsheet; the item columns are on every row.
 */
class OrderCsv
{
    public const HEADER = [
        'Order ID', 'Customer', 'Email', 'Phone', 'Organisation', 'Product', 'Size', 'Item quantity', 'Unit price', 'Item subtotal',
        'Total', 'Deposit', 'Paid', 'Outstanding', 'Order Date', 'Due Date', 'Status', 'Fulfilment', 'Delivery address', 'Delivery fee', 'Notes',
    ];

    /**
     * @param  Builder<Order>  $orders  filtered, with no ordering
     * @param  resource  $out
     */
    public static function write($out, Builder $orders): void
    {
        fwrite($out, "\xEF\xBB\xBF"); // so Excel reads the file as UTF-8
        self::put($out, self::HEADER);

        $orders->with('customer')->chunkByIdDesc(200, function (Collection $chunk) use ($out) {
            $paid = Payment::query()
                ->where('status', Payment::VERIFIED)
                ->whereIn('order_id', $chunk->map(fn (Order $order) => (string) $order->id)->all())
                ->get(['order_id', 'amount_sen'])
                ->groupBy('order_id')
                ->map(fn (Collection $payments) => (int) $payments->sum('amount_sen'));

            foreach ($chunk as $order) {
                self::rows($order, (int) ($paid[(string) $order->id] ?? 0), $out);
            }
        });
    }

    /** @param resource $out */
    private static function rows(Order $order, int $paidSen, $out): void
    {
        $customer = $order->customer;
        $total = (int) $order->total_sen;

        foreach (self::items($order) as $index => $item) {
            $first = $index === 0;
            $quantity = (int) ($item['total_quantity'] ?? 0);
            $unit = (int) ($item['base_price_sen'] ?? 0);

            self::put($out, [
                (string) ($order->number ?: $order->id),
                $customer->name ?? 'Unknown Customer',
                $customer->email ?? '',
                $customer->phone ?? '',
                $customer->organisation ?? '',
                (string) ($item['product_name'] ?? ''),
                self::sizeLabel($item['sizes'] ?? []),
                $quantity,
                self::rm($unit),
                self::rm((int) ($item['subtotal_sen'] ?? $unit * $quantity)),
                $first ? self::rm($total) : '',
                $first ? self::rm((int) $order->deposit_sen) : '',
                $first ? self::rm($paidSen) : '',
                $first ? self::rm(max(0, $total - $paidSen)) : '',
                Shop::format($order->created_at, 'Y-m-d'),
                $order->due_date?->format('Y-m-d') ?? '',
                (string) $order->status,
                (string) ($order->fulfilment ?: 'pickup'),
                (string) ($order->delivery_address ?? ''),
                $first ? self::rm((int) $order->delivery_fee_sen) : '',
                (string) ($order->notes ?? ''),
            ]);
        }
    }

    /**
     * The order's items, or the order itself as one item when it was saved before items existed.
     *
     * @return list<array<string, mixed>>
     */
    private static function items(Order $order): array
    {
        $items = $order->items;
        $items = $items instanceof \Traversable ? iterator_to_array($items) : (array) $items;
        $items = array_values(array_filter(array_map(fn ($item) => is_iterable($item) ? (array) (is_array($item) ? $item : iterator_to_array($item)) : null, $items)));

        if ($items !== []) {
            return $items;
        }

        return [[
            'product_name' => $order->product_name,
            'sizes' => $order->sizes,
            'total_quantity' => $order->total_quantity,
            'subtotal_sen' => $order->total_sen,
        ]];
    }

    private static function sizeLabel(mixed $sizes): string
    {
        $sizes = $sizes instanceof \Traversable ? iterator_to_array($sizes) : (array) $sizes;

        if (array_is_list($sizes)) {
            return implode(', ', array_filter($sizes)) ?: 'N/A';
        }

        $parts = [];
        foreach ($sizes as $size => $quantity) {
            if ((int) $quantity > 0) {
                $parts[] = (int) $quantity > 1 ? "{$size} x{$quantity}" : (string) $size;
            }
        }

        return implode(', ', $parts) ?: 'N/A';
    }

    private static function rm(int $sen): string
    {
        return number_format(Money::toRm($sen), 2, '.', '');
    }

    /**
     * A cell that starts with = + - @ tab or return is run as a formula by a spreadsheet, so a
     * customer could plant one in a name or note. A leading apostrophe makes it text. A phone
     * number such as +60123456789 is safe and is left alone.
     *
     * @param  array<int, string|int>  $row
     * @param  resource  $out
     */
    private static function put($out, array $row): void
    {
        fputcsv($out, array_map(fn ($cell) => self::safe($cell), $row), escape: '');
    }

    private static function safe(string|int $cell): string|int
    {
        if (! is_string($cell) || preg_match('/^\+?\d+$/', $cell) === 1) {
            return $cell;
        }

        return preg_match('/^[=+\-@\t\r]/', $cell) === 1 ? "'".$cell : $cell;
    }
}
