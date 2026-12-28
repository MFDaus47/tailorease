<?php

namespace App\Support;

use App\Models\Order;
use App\Models\OrderAmendment;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;
use MongoDB\BSON\UTCDateTime;

/**
 * The rules for changing the quantities on an order after it has been accepted.
 *
 * Three things hold: an order has at most one open request (`orders.open_amendment_id`),
 * nothing on the order changes until that request is approved, and the new total is never
 * below the money the customer has already paid or submitted.
 *
 * A line with a team list is changed by its list, and its quantities are counted from it.
 *
 * @phpstan-import-type Player from TeamList
 */
final class Amendments
{
    /** Statuses in which a request can be open. In production it can only be sent for a while. */
    public const STATUSES = ['accepted', 'deposit_paid', 'in_production'];

    /** The order may not move into these while a request is open. */
    public const BLOCKED_MOVES = ['in_production', 'quality_check'];

    /** When the customer must have sent a request by, or null when no time limit applies. */
    public static function closesAt(Order $order): ?Carbon
    {
        if ($order->status !== 'in_production') {
            return null;
        }

        $started = null;

        foreach (self::plain($order->status_history) as $entry) {
            $entry = self::plain($entry);

            if (($entry['to'] ?? null) === 'in_production') {
                $at = $entry['at'] ?? null;
                $started = $at instanceof UTCDateTime ? Carbon::instance($at->toDateTime()) : ($at ? Carbon::parse($at) : null);
            }
        }

        // No record of when it started means the window cannot be shown to be open.
        return ($started ?? Carbon::createFromTimestamp(0))->addHours((int) config('tailorease.amendment_window_hours'));
    }

    /** Why a new request cannot be sent right now, or null when it can. */
    public static function problem(Order $order): ?string
    {
        if (! in_array($order->status, self::STATUSES, true) || self::items($order) === []) {
            return 'This order can no longer be changed. Send the shop a message instead.';
        }

        if (filled($order->open_amendment_id)) {
            return 'There is already a change waiting for an answer on this order.';
        }

        $closes = self::closesAt($order);

        if ($closes && now()->greaterThanOrEqualTo($closes)) {
            return 'The time for changes ended on '.Shop::format($closes, 'd M Y, g:i a').'. Send the shop a message instead.';
        }

        return null;
    }

    /** Money the customer has paid, counting payments the shop has not checked yet. */
    public static function paidSen(Order $order): int
    {
        return (int) Payment::query()
            ->where('order_id', (string) $order->id)
            ->whereIn('status', [Payment::PENDING, Payment::VERIFIED])
            ->sum('amount_sen');
    }

    /**
     * The order's lines with the price of each size, taken from the order itself and never
     * from today's catalog.
     *
     * @return list<array{product_name: string, rate: float, sizes: array<string, int>, prices: array<string, int>, players: list<Player>}>
     */
    public static function lines(Order $order): array
    {
        return array_map(function (array $item): array {
            $sizes = array_map(intval(...), self::plain($item['sizes'] ?? []));
            $prices = self::plain($item['size_prices'] ?? []);
            $unit = (int) ($item['base_price_sen'] ?? 0);
            $offered = [];

            foreach ($prices !== [] ? array_keys($prices) : array_keys($sizes) as $size) {
                $offered[$size] = (int) ($prices[$size] ?? $unit);
            }

            return [
                'product_name' => (string) ($item['product_name'] ?? 'Item'),
                'rate' => (float) ($item['deposit_rate'] ?? OrderNumbers::DEFAULT_DEPOSIT_RATE),
                'sizes' => array_replace(array_fill_keys(array_keys($offered), 0), $sizes),
                'prices' => $offered,
                'players' => TeamList::of($item),
            ];
        }, self::items($order));
    }

    /**
     * Checks the quantities a customer asked for. One entry per order line, every size a
     * size that line offers, at least one piece per line, and something actually changed.
     *
     * @param  array<int, mixed>  $items  Each `{sizes: {size: quantity}}` or `{players: [...]}`, in the order's line order
     * @return array{sizes: list<array<string, int>>, players: list<list<Player>>}
     *
     * @throws ValidationException
     */
    public static function requested(Order $order, array $items): array
    {
        $lines = self::lines($order);
        $items = array_values($items);

        if (count($items) !== count($lines)) {
            throw ValidationException::withMessages(['items' => 'The order has changed. Reload the page and try again.']);
        }

        $requested = [];
        $teams = [];
        $changed = false;

        foreach ($lines as $index => $line) {
            $given = is_array($items[$index]) && is_array($items[$index]['sizes'] ?? null) ? $items[$index]['sizes'] : [];
            $sizes = $line['sizes'];
            $players = [];

            if ($line['players'] !== []) {
                $offered = array_map(strval(...), array_keys($line['prices']));
                $players = TeamList::parse(is_array($items[$index]) ? ($items[$index]['players'] ?? null) : null, $offered, 'items');
                $given = TeamList::sizes($players, $offered);
            }

            foreach ($given as $size => $quantity) {
                $number = is_numeric($quantity) ? (float) $quantity : null;

                if (! array_key_exists((string) $size, $line['prices'])) {
                    throw ValidationException::withMessages(['items' => "Size {$size} is not offered on {$line['product_name']}."]);
                }

                if ($number === null || $number != floor($number) || $number < 0 || $number > OrderPricing::MAX_PER_SIZE) {
                    throw ValidationException::withMessages(['items' => 'Use whole numbers from 0 to '.OrderPricing::MAX_PER_SIZE.'.']);
                }

                $sizes[$size] = (int) $number;
            }

            if (array_sum($sizes) < 1) {
                throw ValidationException::withMessages(['items' => "Keep at least one piece of {$line['product_name']}."]);
            }

            $changed = $changed || $sizes != $line['sizes'] || $players !== $line['players'];
            $requested[] = $sizes;
            $teams[] = $players;
        }

        if (! $changed) {
            throw ValidationException::withMessages(['items' => 'Change at least one quantity or player.']);
        }

        return ['sizes' => $requested, 'players' => $teams];
    }

    /**
     * What the order would look like with these quantities and this delivery fee. The
     * deposit is worked out again only while nothing has been paid towards it.
     *
     * @param  list<array<string, int>>  $sizes
     * @return array{items: list<array<string, mixed>>, total_quantity: int, total_sen: int, deposit_sen: int, delivery_fee_sen: int}
     */
    public static function quote(Order $order, array $sizes, int $feeSen): array
    {
        $items = self::items($order);
        $subtotals = 0;
        $depositShare = 0.0;
        $quantity = 0;

        foreach (self::lines($order) as $index => $line) {
            $subtotal = 0;

            foreach ($sizes[$index] as $size => $pieces) {
                $subtotal += $pieces * ($line['prices'][$size] ?? 0);
            }

            $items[$index]['sizes'] = $sizes[$index];
            $items[$index]['total_quantity'] = array_sum($sizes[$index]);
            $items[$index]['subtotal_sen'] = $subtotal;

            $quantity += $items[$index]['total_quantity'];
            $subtotals += $subtotal;
            $depositShare += $subtotal * $line['rate'];
        }

        $total = $subtotals + $feeSen;
        $deposit = self::paidSen($order) > 0 ? (int) $order->deposit_sen : (int) round(round($depositShare, 4));

        return [
            'items' => $items,
            'total_quantity' => $quantity,
            'total_sen' => $total,
            'deposit_sen' => min($deposit, $total),
            'delivery_fee_sen' => $feeSen,
        ];
    }

    /** Why this total is not allowed, or null when it is. */
    public static function belowPaid(Order $order, int $totalSen): ?string
    {
        $paid = self::paidSen($order);

        return $totalSen < $paid
            ? 'The new total cannot be less than the '.Money::format($paid).' already paid.'
            : null;
    }

    /**
     * Records a request and marks the order as waiting on it. Returns null when another
     * request, or a status change, got there first.
     *
     * @param  list<array<string, int>>  $sizes
     * @param  list<list<Player>>  $players  One list per line, empty where the line has no team list
     */
    public static function open(Order $order, User $customer, array $sizes, array $players, string $reason): ?OrderAmendment
    {
        $lines = self::lines($order);
        $quote = self::quote($order, $sizes, (int) $order->delivery_fee_sen);

        $amendment = OrderAmendment::create([
            'order_id' => (string) $order->id,
            'requested_by' => (string) $customer->id,
            'reason' => $reason,
            'status' => OrderAmendment::PENDING,
            'sizes' => $sizes,
            'lines' => array_map(fn (array $line, array $after, array $team) => [
                'product_name' => $line['product_name'],
                'before' => $line['sizes'],
                'after' => $after,
                ...($team !== [] ? ['players_before' => $line['players'], 'players' => $team] : []),
            ], $lines, $sizes, $players),
            'before' => self::figures($order),
            'after' => self::figures($order, $quote),
        ]);

        // One conditional update, so two tabs cannot open two requests.
        $claimed = Order::query()
            ->where('_id', $order->getKey())
            ->where('status', (string) $order->status)
            ->whereNull('open_amendment_id')
            ->toBase()
            ->update(['$set' => ['open_amendment_id' => (string) $amendment->id]]);

        if ($claimed !== 1) {
            $amendment->delete();

            return null;
        }

        return $amendment;
    }

    /**
     * Applies a request to its order. Returns why it could not, or null when it was applied.
     */
    public static function apply(OrderAmendment $amendment, string $from, User $by, int $feeSen, ?string $dueDate): ?string
    {
        $order = Order::findOrFail($amendment->order_id);

        if ((string) $order->open_amendment_id !== (string) $amendment->id || ! in_array($order->status, self::STATUSES, true)) {
            return 'This request has already been answered.';
        }

        $quote = self::quote($order, self::sizesOf($amendment), $feeSen);

        if ($problem = self::belowPaid($order, $quote['total_sen'])) {
            return $problem;
        }

        if (! self::move($amendment, [$from], OrderAmendment::APPROVED, $by)) {
            return 'This request has already been answered.';
        }

        $items = $quote['items'];

        foreach (array_values(self::plain($amendment->lines)) as $index => $line) {
            if (($players = TeamList::of($line)) !== []) {
                $items[$index]['players'] = $players;
            }
        }

        $now = new UTCDateTime(now());

        $applied = Order::query()
            ->where('_id', $order->getKey())
            ->where('status', (string) $order->status)
            ->where('open_amendment_id', (string) $amendment->id)
            ->toBase()
            ->update(['$set' => [
                'items' => $items,
                'sizes' => $items[0]['sizes'],
                'total_quantity' => $quote['total_quantity'],
                'total_sen' => $quote['total_sen'],
                'deposit_sen' => $quote['deposit_sen'],
                'remaining_balance_sen' => $quote['total_sen'] - $quote['deposit_sen'],
                'delivery_fee_sen' => $quote['delivery_fee_sen'],
                'due_date' => $dueDate ? new UTCDateTime(Carbon::parse($dueDate, 'UTC')) : null,
                'amended_at' => $now,
                'open_amendment_id' => null,
                'updated_at' => $now,
            ]]);

        if ($applied !== 1) {
            // The order moved in between, so the request goes back to where it was.
            OrderAmendment::query()->where('_id', $amendment->getKey())->toBase()
                ->update(['$set' => ['status' => $from, 'decided_by' => null, 'decided_at' => null]]);

            return 'The order changed just now. Check it and answer again.';
        }

        OrderAmendment::query()->where('_id', $amendment->getKey())->toBase()
            ->update(['$set' => ['after' => [...self::figures($order, $quote), 'due_date' => $dueDate]]]);

        return null;
    }

    /**
     * The tailor agrees, but with a different due date or delivery fee. The customer has to
     * accept before anything changes. Returns why it could not, or null when it was sent.
     */
    public static function propose(OrderAmendment $amendment, User $by, int $feeSen, ?string $dueDate): ?string
    {
        $order = Order::findOrFail($amendment->order_id);
        $quote = self::quote($order, self::sizesOf($amendment), $feeSen);

        if ($problem = self::belowPaid($order, $quote['total_sen'])) {
            return $problem;
        }

        $moved = self::move($amendment, [OrderAmendment::PENDING], OrderAmendment::AWAITING_CUSTOMER, $by, extra: [
            'proposed' => ['due_date' => $dueDate, 'delivery_fee_sen' => $feeSen],
            'after' => [...self::figures($order, $quote), 'due_date' => $dueDate],
        ]);

        return $moved ? null : 'This request has already been answered.';
    }

    /**
     * Ends a request without changing the order's figures.
     *
     * @param  list<string>  $from
     */
    public static function end(OrderAmendment $amendment, array $from, string $to, User $by, ?string $note = null): bool
    {
        if (! self::move($amendment, $from, $to, $by, $note)) {
            return false;
        }

        Order::query()->where('_id', $amendment->order_id)->where('open_amendment_id', (string) $amendment->id)
            ->toBase()->update(['$set' => ['open_amendment_id' => null]]);

        return true;
    }

    /** A cancelled order has nothing left to change. */
    public static function closeFor(Order $order): void
    {
        OrderAmendment::query()
            ->where('order_id', (string) $order->id)
            ->whereIn('status', OrderAmendment::OPEN)
            ->toBase()
            ->update(['$set' => ['status' => OrderAmendment::CLOSED, 'decided_at' => new UTCDateTime(now())]]);
    }

    /** @return list<array<string, int>> */
    public static function sizesOf(OrderAmendment $amendment): array
    {
        return array_values(array_map(
            fn (mixed $sizes) => array_map(intval(...), self::plain($sizes)),
            self::plain($amendment->sizes),
        ));
    }

    /**
     * A request for the pages, with money in ringgit.
     *
     * @return array<string, mixed>
     */
    public static function present(OrderAmendment $amendment): array
    {
        $figures = function (mixed $given): array {
            $figures = self::plain($given);

            return [
                'quantity' => (int) ($figures['total_quantity'] ?? 0),
                'total' => Money::toRm((int) ($figures['total_sen'] ?? 0)),
                'deposit' => Money::toRm((int) ($figures['deposit_sen'] ?? 0)),
                'deliveryFee' => Money::toRm((int) ($figures['delivery_fee_sen'] ?? 0)),
                'dueDate' => $figures['due_date'] ?? null,
            ];
        };

        return [
            'id' => (string) $amendment->id,
            'status' => (string) $amendment->status,
            'reason' => (string) $amendment->reason,
            'note' => $amendment->decision_note ?: null,
            'sentAt' => Shop::format($amendment->created_at, 'd M Y, g:i a'),
            'answeredAt' => $amendment->decided_at ? Shop::format($amendment->decided_at, 'd M Y, g:i a') : null,
            'lines' => array_values(array_map(function (mixed $line): array {
                $line = self::plain($line);

                return [
                    'product' => (string) ($line['product_name'] ?? 'Item'),
                    'before' => array_map(intval(...), self::plain($line['before'] ?? [])),
                    'after' => array_map(intval(...), self::plain($line['after'] ?? [])),
                    'playersBefore' => TeamList::of(['players' => $line['players_before'] ?? []]),
                    'players' => TeamList::of($line),
                ];
            }, self::plain($amendment->lines))),
            'before' => $figures($amendment->before),
            'after' => $figures($amendment->after),
        ];
    }

    /**
     * @param  array{total_quantity?: int, total_sen?: int, deposit_sen?: int, delivery_fee_sen?: int}  $quote
     * @return array{total_quantity: int, total_sen: int, deposit_sen: int, delivery_fee_sen: int, due_date: ?string}
     */
    private static function figures(Order $order, array $quote = []): array
    {
        return [
            'total_quantity' => (int) ($quote['total_quantity'] ?? $order->total_quantity),
            'total_sen' => (int) ($quote['total_sen'] ?? $order->total_sen),
            'deposit_sen' => (int) ($quote['deposit_sen'] ?? $order->deposit_sen),
            'delivery_fee_sen' => (int) ($quote['delivery_fee_sen'] ?? $order->delivery_fee_sen),
            'due_date' => $order->due_date?->format('Y-m-d'),
        ];
    }

    /**
     * One conditional update, so a second click or a second person changes nothing.
     *
     * @param  list<string>  $from
     * @param  array<string, mixed>  $extra
     */
    private static function move(OrderAmendment $amendment, array $from, string $to, User $by, ?string $note = null, array $extra = []): bool
    {
        return OrderAmendment::query()
            ->where('_id', $amendment->getKey())
            ->whereIn('status', $from)
            ->toBase()
            ->update(['$set' => [
                ...$extra,
                'status' => $to,
                'decided_by' => (string) $by->id,
                'decided_at' => new UTCDateTime(now()),
                'decision_note' => $note,
                'updated_at' => new UTCDateTime(now()),
            ]]) === 1;
    }

    /** @return list<array<string, mixed>> */
    private static function items(Order $order): array
    {
        return array_values(array_map(self::plain(...), self::plain($order->items)));
    }

    /** @return array<array-key, mixed> */
    private static function plain(mixed $value): array
    {
        if ($value instanceof \Traversable) {
            return iterator_to_array($value);
        }

        return is_array($value) ? $value : (is_object($value) ? (array) $value : []);
    }
}
