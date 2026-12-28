<?php

namespace App\Support;

use App\Models\Order;
use App\Models\Payment;

/**
 * What goes on a quotation, invoice or receipt. Everything here is read from the order and
 * its verified payments, never from the request, so the paper always matches the records.
 */
class Documents
{
    private const METHODS = [
        'bank_transfer' => 'Bank transfer',
        'duitnow' => 'DuitNow',
        'cash' => 'Cash',
        'chip' => 'Online (CHIP)',
        'legacy' => 'Earlier payment',
    ];

    /** A quotation until the deposit is paid, an invoice from then on. */
    public static function isInvoice(Order $order): bool
    {
        return in_array((string) $order->status, ['deposit_paid', 'in_production', 'quality_check', 'ready', 'completed'], true);
    }

    /** @return array<string, mixed> */
    public static function forOrder(Order $order): array
    {
        $invoice = self::isInvoice($order);
        $paid = self::paidSen($order);
        $total = (int) $order->total_sen;

        return [
            ...self::common($order),
            'title' => $invoice ? 'Invoice' : 'Quotation',
            'number' => $invoice ? self::invoiceNumber($order) : 'QT-'.substr((string) $order->number, 3),
            'date' => Shop::today()->format('j M Y'),
            'due_date' => $order->due_date?->format('j M Y'),
            // Says the paper replaces an earlier one with different quantities.
            'amended' => $order->amended_at ? Shop::format($order->amended_at, 'j M Y') : null,
            'lines' => self::lines($order),
            'delivery_fee_sen' => (int) $order->delivery_fee_sen,
            'total_sen' => $total,
            'deposit_sen' => (int) $order->deposit_sen,
            'paid_sen' => $paid,
            'outstanding_sen' => max($total - $paid, 0),
            'payments' => Payment::query()->where('order_id', (string) $order->id)->where('status', Payment::VERIFIED)->orderBy('created_at')->get()
                ->map(fn (Payment $payment) => [
                    'kind' => ucfirst((string) $payment->kind),
                    'method' => self::METHODS[$payment->method] ?? (string) $payment->method,
                    'date' => Shop::format($payment->verified_at, 'j M Y'),
                    'amount_sen' => (int) $payment->amount_sen,
                ])->all(),
        ];
    }

    /** @return array<string, mixed> */
    public static function forReceipt(Payment $payment): array
    {
        $order = Order::with('customer')->findOrFail((string) $payment->order_id);
        $total = (int) $order->total_sen;
        $paid = self::paidSen($order);

        return [
            ...self::common($order),
            'title' => 'Receipt',
            'number' => self::receiptNumber($payment),
            'date' => Shop::format($payment->verified_at, 'j M Y'),
            'kind' => ucfirst((string) $payment->kind),
            'method' => self::METHODS[$payment->method] ?? (string) $payment->method,
            'reference' => $payment->reference,
            'amount_sen' => (int) $payment->amount_sen,
            'total_sen' => $total,
            'paid_sen' => $paid,
            'outstanding_sen' => max($total - $paid, 0),
        ];
    }

    /** @return array<string, mixed> */
    private static function common(Order $order): array
    {
        $customer = $order->customer;

        return [
            'shop' => config('tailorease.shop'),
            'order_number' => (string) $order->number,
            'order_name' => $order->order_name,
            'customer' => [
                'name' => $customer->name ?? 'Customer',
                'organisation' => $customer?->organisation,
                'phone' => $customer?->phone,
                'email' => $customer?->email,
            ],
            'fulfilment' => $order->fulfilment === 'delivery' ? 'Delivery' : 'Collect from the shop',
            'delivery_address' => $order->fulfilment === 'delivery' ? $order->delivery_address : null,
        ];
    }

    /**
     * One line per product and size, so the paper can be checked against the garments.
     *
     * @return array<int, array{product: string, size: string, quantity: int, unit_sen: int, amount_sen: int}>
     */
    private static function lines(Order $order): array
    {
        $items = is_array($order->items) && $order->items !== [] ? $order->items : [[
            'product_name' => $order->product_name,
            'sizes' => $order->sizes,
            'base_price_sen' => $order->total_quantity > 0 ? intdiv((int) $order->total_sen - (int) $order->delivery_fee_sen, (int) $order->total_quantity) : 0,
        ]];
        $lines = [];

        foreach ($items as $item) {
            $unit = (int) ($item['base_price_sen'] ?? 0);
            $prices = (array) ($item['size_prices'] ?? []);

            foreach ((array) ($item['sizes'] ?? []) as $size => $quantity) {
                if ((int) $quantity > 0) {
                    $each = (int) ($prices[$size] ?? $unit);
                    $lines[] = [
                        'product' => (string) ($item['product_name'] ?? 'Item'),
                        'size' => (string) $size,
                        'quantity' => (int) $quantity,
                        'unit_sen' => $each,
                        'amount_sen' => $each * (int) $quantity,
                    ];
                }
            }
        }

        return $lines;
    }

    private static function paidSen(Order $order): int
    {
        return (int) Payment::query()->where('order_id', (string) $order->id)->where('status', Payment::VERIFIED)->sum('amount_sen');
    }

    /** Assigned the first time an invoice is made and kept, so reprinting never changes it. */
    private static function invoiceNumber(Order $order): string
    {
        return self::assign(Order::class, (string) $order->id, 'invoice_number', 'INV-', 'invoices');
    }

    private static function receiptNumber(Payment $payment): string
    {
        return self::assign(Payment::class, (string) $payment->id, 'receipt_number', 'RC-', 'receipts');
    }

    /**
     * @param  class-string<Order|Payment>  $model
     */
    private static function assign(string $model, string $id, string $field, string $prefix, string $counter): string
    {
        $current = $model::query()->where('_id', $id)->value($field);

        if (is_string($current) && $current !== '') {
            return $current;
        }

        $candidate = $prefix.str_pad((string) Counter::next($counter, 0), 4, '0', STR_PAD_LEFT);

        // Only one of two simultaneous requests wins; the other reads the winner's number.
        $claimed = $model::query()->where('_id', $id)->whereNull($field)->toBase()->update(['$set' => [$field => $candidate]]);

        return $claimed === 1 ? $candidate : (string) $model::query()->where('_id', $id)->value($field);
    }
}
