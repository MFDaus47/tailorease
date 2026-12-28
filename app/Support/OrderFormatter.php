<?php

namespace App\Support;

use App\Models\Design;
use App\Models\Order;
use App\Models\OrderAmendment;
use App\Models\Payment;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use MongoDB\BSON\UTCDateTime;

class OrderFormatter
{
    /** The order columns that hold a stored file, and the key each one is served under. */
    private const FILE_KEYS = [
        'design_file_path' => 'preview',
        'design_source_path' => 'source',
        'design_print_path' => 'print',
        'design_front_path' => 'front',
        'design_back_path' => 'back',
        'design_layout_svg_path' => 'layout',
        'design_vector_path' => 'vector',
        'design_vector_raster_path' => 'raster',
    ];

    public static function sizeLabel(mixed $sizes): string
    {
        if (! is_array($sizes) || count($sizes) === 0) {
            return 'N/A';
        }

        if (array_is_list($sizes)) {
            $label = implode(', ', array_filter($sizes));

            return $label !== '' ? $label : 'N/A';
        }

        $active = array_filter($sizes, fn ($quantity) => (int) $quantity > 0);
        $label = implode(', ', array_map(
            fn ($size, $quantity) => ((int) $quantity > 1) ? "{$size} ×{$quantity}" : (string) $size,
            array_keys($active),
            array_values($active),
        ));

        return $label !== '' ? $label : 'N/A';
    }

    public static function productSummary(Order $order): string
    {
        $items = $order->items;

        if ($items instanceof \Traversable) {
            $items = iterator_to_array($items);
        }

        if (is_array($items) && count($items) > 1) {
            return implode(', ', array_map(
                fn ($item) => "{$item['product_name']} ({$item['total_quantity']} pcs)",
                $items,
            ));
        }

        return (string) $order->product_name;
    }

    /**
     * What the order form needs to edit an order. Quantities and money are numbers even
     * for orders saved before they were, and the bulky design JSON stays on the server.
     *
     * @return array<string, mixed>
     */
    public static function forEdit(Order $order): array
    {
        $data = $order->toArray();
        unset($data['design_doc'], $data['design_edit']);

        $data = OrderNumbers::order($data);
        $id = (string) $order->id;

        // The page gets file routes, never a path on the private disk.
        foreach (self::FILE_KEYS as $column => $key) {
            if (array_key_exists($column, $data)) {
                $data[$column] = StoredFile::orderUrl($id, $key, $data[$column]);
            }
        }

        $data['design_panels'] = self::panels($order);

        return [
            ...$data,
            'id' => $id,
            'total' => Money::toRm((int) ($data['total_sen'] ?? 0)),
            'deposit' => Money::toRm((int) ($data['deposit_sen'] ?? 0)),
            'remaining_balance' => Money::toRm((int) ($data['remaining_balance_sen'] ?? 0)),
            'items' => array_map(self::presentItem(...), array_values((array) ($data['items'] ?? []))),
        ];
    }

    /** @return array<string, mixed> */
    public static function forCustomer(Order $order): array
    {
        $customer = $order->customer;

        return [
            ...self::shared($order),
            'customer_name' => $customer?->name ?? 'Unknown Customer',
            'customer_email' => $customer?->email ?? 'N/A',
            'customer' => $customer?->name ?? 'Unknown Customer',
            'customerEmail' => $customer?->email ?? '',
            'customerPhone' => $customer?->phone ?: null,
            'organisation' => $customer?->organisation ?: null,
            // Which product's garment the pages draw for this order.
            'productId' => $order->product_id ? (string) $order->product_id : null,
            'deliveryDate' => $order->due_date?->format('j M Y'),
        ];
    }

    /** @return array<string, mixed> */
    public static function forTailor(Order $order): array
    {
        $customer = $order->customer;
        $nameParts = collect(explode(' ', trim((string) ($customer?->name ?? ''))))->filter()->values();
        $avatar = '??';

        if ($nameParts->count() === 1) {
            $avatar = strtoupper(substr((string) $nameParts->first(), 0, 2));
        } elseif ($nameParts->count() > 1) {
            $avatar = strtoupper(substr((string) $nameParts->get(0), 0, 1).substr((string) $nameParts->get(1), 0, 1));
        }

        return [
            ...self::shared($order),
            'customer' => $customer?->name ?? 'Unknown Customer',
            'customerEmail' => $customer?->email ?? '',
            'customerPhone' => $customer?->phone ?: null,
            'organisation' => $customer?->organisation ?: null,
            'avatar' => $avatar,
            'productId' => (string) $order->product_id,
            'deliveryDate' => $order->due_date?->format('Y-m-d'),
        ];
    }

    /**
     * Adds the shirt colour and picture kind of each studio design, so a page can show it on a 3D shirt.
     * One query for the whole list.
     *
     * @param  array<int, array<string, mixed>>  $orders  as `forCustomer` or `forTailor` made them
     * @return array<int, array<string, mixed>>
     */
    public static function withDesigns(array $orders): array
    {
        $ids = array_values(array_unique(array_filter(array_column($orders, 'designId'))));
        $designs = $ids === []
            ? []
            : Design::query()->whereIn('_id', $ids)->get(['shirt_color', 'preview_layout', 'elements.type', 'elements.panels'])->keyBy(fn (Design $design) => (string) $design->id)->all();

        return array_map(fn (array $order) => [
            ...$order,
            'designColor' => ($design = $designs[$order['designId'] ?? ''] ?? null) ? (string) $design->shirt_color : null,
            'designSheet' => $design?->preview_layout === 'sheet',
            'designPatternedSleeves' => collect($design->elements ?? [])->contains(
                fn ($element) => is_array($element) && ($element['type'] ?? null) === 'background' && in_array('sleeve_left', (array) ($element['panels'] ?? []), true),
            ),
        ], $orders);
    }

    /**
     * The payments that hold a slot: verified ones count, a pending one is on its way.
     *
     * @return Collection<int, Payment>
     */
    // shortcut: one indexed query per order (max 25 a page), batch it if a list ever goes unpaged and large.
    private static function livePayments(Order $order): Collection
    {
        return Payment::query()
            ->where('order_id', (string) $order->id)
            ->whereIn('status', [Payment::VERIFIED, Payment::PENDING])
            ->get(['status', 'method', 'amount_sen'])
            ->toBase();
    }

    /** `shop` when the tailor has to confirm a payment, `online` when one was started on CHIP and not finished. */
    private static function pendingWith(?Payment $payment): ?string
    {
        return $payment ? ($payment->method === 'chip' ? 'online' : 'shop') : null;
    }

    /**
     * @return array<string, mixed>
     */
    private static function shared(Order $order): array
    {
        $payments = self::livePayments($order);
        // Verified payments only; remaining_balance_sen is fixed at pricing time and never drops.
        $paid = (int) $payments->where('status', Payment::VERIFIED)->sum('amount_sen');

        return [
            'id' => (string) $order->id,
            'number' => (string) ($order->number ?: ''),
            'name' => filled($order->order_name) ? (string) $order->order_name : null,
            'product' => self::productSummary($order),
            'quantity' => (int) $order->total_quantity,
            'size' => self::sizeLabel($order->sizes),
            'total' => Money::toRm((int) $order->total_sen),
            'deposit' => Money::toRm((int) $order->deposit_sen),
            'remaining' => Money::toRm((int) $order->remaining_balance_sen),
            'paid' => Money::toRm($paid),
            'owed' => Money::toRm(max(0, (int) $order->total_sen - $paid)),
            'paymentPending' => self::pendingWith($payments->firstWhere('status', Payment::PENDING)),
            'due_date' => $order->due_date?->format('Y-m-d'),
            'date' => Shop::format($order->created_at, 'j M Y'),
            'createdAt' => Shop::format($order->created_at, 'Y-m-d'),
            'status' => (string) $order->status,
            'fulfilment' => $order->fulfilment === 'delivery' ? 'delivery' : 'pickup',
            'deliveryAddress' => $order->fulfilment === 'delivery' ? ($order->delivery_address ?: null) : null,
            'deliveryFee' => Money::toRm((int) $order->delivery_fee_sen),
            'rejectionReason' => $order->rejection_reason ?: null,
            'cancellationReason' => $order->cancellation_reason ?: null,
            'cancelledBy' => $order->cancelled_by ?: null,
            'refundDue' => Money::toRm((int) $order->refund_due_sen),
            'forfeited' => Money::toRm((int) $order->forfeited_sen),
            'refundedAt' => $order->refunded_at ? Shop::format($order->refunded_at, 'j M Y') : null,
            'trackingNumber' => $order->tracking_number ?: null,
            'dispatchedAt' => $order->dispatched_at ? Shop::format($order->dispatched_at, 'j M Y') : null,
            'dispatchPhotos' => array_map(
                fn (mixed $photo, int $index) => StoredFile::versioned('/orders/'.$order->id.'/files/dispatch.'.$index, ((array) $photo)['path'] ?? null),
                $photos = array_values((array) $order->dispatch_photos),
                array_keys($photos),
            ),
            'history' => self::history($order),
            // `pending` waits for the tailor, `awaiting_customer` for the customer, null when nothing is open.
            'changeRequest' => filled($order->open_amendment_id)
                ? OrderAmendment::query()->find($order->open_amendment_id)?->status
                : null,
            'notes' => $order->notes ?: null,
            'hasDesign' => (bool) $order->has_design,
            'designId' => $order->design_id ? (string) $order->design_id : null,
            'designPreview' => StoredFile::versioned(self::fileUrl($order, 'preview', $order->design_file_path), $order->design_file_path),
            'designPrint' => self::fileUrl($order, 'print', $order->design_print_path),
            'designFront' => self::fileUrl($order, 'front', $order->design_front_path),
            'designBack' => self::fileUrl($order, 'back', $order->design_back_path),
            'designVector' => self::fileUrl($order, 'vector', $order->design_vector_path),
            'designVectorRaster' => StoredFile::versioned(self::fileUrl($order, 'raster', $order->design_vector_raster_path), $order->design_vector_raster_path),
            'designVectorPages' => $order->design_vector_pages ? (int) $order->design_vector_pages : null,
            'designLayout' => self::layoutUrl($order),
            'designPanels' => self::panels($order),
            'items' => self::items($order),
        ];
    }

    private static function fileUrl(Order $order, string $key, mixed $path): ?string
    {
        return StoredFile::orderUrl((string) $order->id, $key, $path);
    }

    /** The layout is usually the print file itself, so it shares that route. */
    private static function layoutUrl(Order $order): ?string
    {
        $layout = $order->design_layout_svg_path ?: $order->design_print_path;

        return $layout === $order->design_print_path
            ? self::fileUrl($order, 'print', $layout)
            : self::fileUrl($order, 'layout', $layout);
    }

    /**
     * @return array<int, array{id: string, label: string, path: string}>
     */
    private static function panels(Order $order): array
    {
        $panels = $order->design_panels;

        if ($panels instanceof \Traversable) {
            $panels = iterator_to_array($panels);
        }

        if (! is_array($panels)) {
            return [];
        }

        $clean = [];

        foreach ($panels as $panel) {
            if ($panel instanceof \Traversable) {
                $panel = iterator_to_array($panel);
            }

            if (! is_array($panel) || empty($panel['path'])) {
                continue;
            }

            $clean[] = [
                'id' => (string) ($panel['id'] ?? ''),
                'label' => (string) ($panel['label'] ?? 'Panel'),
                'path' => (string) StoredFile::orderUrl((string) $order->id, 'panel.'.($panel['id'] ?? ''), $panel['path']),
            ];
        }

        return $clean;
    }

    /**
     * @return array<int, mixed>
     */
    private static function items(Order $order): array
    {
        $items = $order->items;

        if ($items instanceof \Traversable) {
            $items = iterator_to_array($items);
        }

        return array_map(self::presentItem(...), is_array($items) ? array_values($items) : []);
    }

    /**
     * Every status change, oldest first. Times are UTC in ISO 8601; the page shows them in Malaysia time.
     *
     * @return array<int, array{from: ?string, to: string, at: ?string, by_role: string, note: ?string}>
     */
    private static function history(Order $order): array
    {
        $entries = $order->status_history;
        $entries = $entries instanceof \Traversable ? iterator_to_array($entries) : $entries;

        return array_map(function ($entry): array {
            $entry = $entry instanceof \Traversable ? iterator_to_array($entry) : (array) $entry;
            $at = $entry['at'] ?? null;
            $at = $at instanceof UTCDateTime ? Carbon::instance($at->toDateTime()) : ($at ? Carbon::parse($at) : null);

            return [
                'from' => $entry['from'] ?? null,
                'to' => (string) ($entry['to'] ?? ''),
                'at' => $at?->utc()->toIso8601ZuluString(),
                'by_role' => (string) ($entry['by_role'] ?? 'system'),
                'note' => $entry['note'] ?? null,
            ];
        }, is_array($entries) ? array_values($entries) : []);
    }

    /**
     * An item for the pages: prices in ringgit next to the stored sen.
     *
     * @return array<string, mixed>
     */
    private static function presentItem(mixed $item): array
    {
        $item = $item instanceof \Traversable ? iterator_to_array($item) : (array) $item;

        return [
            ...$item,
            'base_price' => Money::toRm((int) ($item['base_price_sen'] ?? 0)),
            'subtotal' => Money::toRm((int) ($item['subtotal_sen'] ?? 0)),
        ];
    }
}
