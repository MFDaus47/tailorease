<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use MongoDB\BSON\UTCDateTime;
use MongoDB\Laravel\Connection;

/**
 * The numbers on the Reports page, worked out by the database for a date range of Malaysian
 * days.
 *
 *  - Order value: orders placed in the range that the tailor accepted, up to completed. A
 *    pending, rejected or cancelled order is not value.
 *  - Collected: verified payments dated in the range (the date the tailor verified them),
 *    whatever has happened to the order since.
 *  - Outstanding: for those same orders, the total less what has been verified so far.
 */
class Reports
{
    /** Statuses whose total counts as order value. */
    public const VALUE_STATUSES = ['accepted', 'deposit_paid', 'in_production', 'quality_check', 'ready', 'completed'];

    public const MAX_MONTHS = 24;

    public function __construct(
        public readonly CarbonImmutable $from,
        public readonly CarbonImmutable $to,
    ) {}

    /**
     * The six Malaysian months up to today.
     *
     * @return array{0: string, 1: string}
     */
    public static function defaultRange(): array
    {
        return [Shop::today()->startOfMonth()->subMonths(5)->toDateString(), Shop::today()->toDateString()];
    }

    public static function forDays(string $from, string $to): self
    {
        $tz = Shop::timezone();

        return new self(
            CarbonImmutable::createFromFormat('Y-m-d', $from, $tz)->startOfDay(),
            CarbonImmutable::createFromFormat('Y-m-d', $to, $tz)->endOfDay(),
        );
    }

    /** @return array<string, mixed> */
    public function build(): array
    {
        $months = $this->emptyMonths();
        $funnel = array_fill_keys(OrderStatus::ALL, 0);
        $value = 0;
        $outstanding = 0;

        foreach ($this->orderGroups() as $row) {
            $key = (string) $row['_id']['month'];
            $status = (string) $row['_id']['status'];
            $count = (int) $row['orders'];

            if (isset($months[$key])) {
                $months[$key]['orders'] += $count;

                foreach (['completed', 'rejected', 'cancelled'] as $final) {
                    if ($status === $final) {
                        $months[$key][$final] += $count;
                    }
                }

                if (in_array($status, self::VALUE_STATUSES, true)) {
                    $months[$key]['orderValueSen'] += (int) $row['value'];
                    $months[$key]['outstandingSen'] += (int) $row['outstanding'];
                }
            }

            $funnel[$status] = ($funnel[$status] ?? 0) + $count;

            if (in_array($status, self::VALUE_STATUSES, true)) {
                $value += (int) $row['value'];
                $outstanding += (int) $row['outstanding'];
            }
        }

        $collected = 0;

        foreach ($this->paymentGroups() as $row) {
            $key = (string) $row['_id'];
            $collected += (int) $row['sen'];

            if (isset($months[$key])) {
                $months[$key]['collectedSen'] += (int) $row['sen'];
            }
        }

        $lead = $this->averageLeadDays();

        return [
            'range' => ['from' => $this->from->toDateString(), 'to' => $this->to->toDateString()],
            'months' => array_map(fn (array $month) => [
                'key' => $month['key'], 'month' => $month['month'], 'year' => $month['year'],
                'orders' => $month['orders'], 'completed' => $month['completed'], 'rejected' => $month['rejected'], 'cancelled' => $month['cancelled'],
                'orderValue' => Money::toRm($month['orderValueSen']),
                'collected' => Money::toRm($month['collectedSen']),
                'outstanding' => Money::toRm($month['outstandingSen']),
            ], array_values($months)),
            'totals' => [
                'orders' => array_sum($funnel),
                'orderValue' => Money::toRm($value),
                'collected' => Money::toRm($collected),
                'outstanding' => Money::toRm($outstanding),
                'completed' => $funnel['completed'],
                'rejected' => $funnel['rejected'],
                'cancelled' => $funnel['cancelled'],
                'avgLeadDays' => $lead,
            ],
            'funnel' => array_map(fn (string $status) => ['status' => $status, 'count' => $funnel[$status]], OrderStatus::ALL),
            'products' => $this->products(),
        ];
    }

    /** @return array<string, array<string, mixed>> */
    private function emptyMonths(): array
    {
        $months = [];

        for ($month = $this->from->startOfMonth(); $month <= $this->to; $month = $month->addMonth()) {
            $months[$month->format('Y-m')] = [
                'key' => $month->format('Y-m'), 'month' => $month->format('M'), 'year' => (int) $month->format('Y'),
                'orders' => 0, 'completed' => 0, 'rejected' => 0, 'cancelled' => 0,
                'orderValueSen' => 0, 'collectedSen' => 0, 'outstandingSen' => 0,
            ];
        }

        return $months;
    }

    /** @return array<string, mixed> */
    private function inRange(string $field): array
    {
        return [$field => ['$gte' => new UTCDateTime($this->from), '$lte' => new UTCDateTime($this->to)]];
    }

    /** @return array<string, mixed> */
    private function month(string $field): array
    {
        return ['$dateToString' => ['format' => '%Y-%m', 'date' => $field, 'timezone' => Shop::timezone()]];
    }

    /**
     * Order counts, value, and what is still owed, for each month and status.
     *
     * @return list<array<string, mixed>>
     */
    private function orderGroups(): array
    {
        return $this->aggregate('orders', [
            ['$match' => $this->inRange('created_at')],
            ['$lookup' => [
                'from' => 'payments',
                'let' => ['oid' => ['$toString' => '$_id']],
                'pipeline' => [
                    ['$match' => ['$expr' => ['$and' => [['$eq' => ['$order_id', '$$oid']], ['$eq' => ['$status', 'verified']]]]]],
                    ['$group' => ['_id' => null, 'paid' => ['$sum' => '$amount_sen']]],
                ],
                'as' => 'paid',
            ]],
            ['$addFields' => ['paid_sen' => ['$ifNull' => [['$arrayElemAt' => ['$paid.paid', 0]], 0]]]],
            ['$group' => [
                '_id' => ['month' => $this->month('$created_at'), 'status' => '$status'],
                'orders' => ['$sum' => 1],
                'value' => ['$sum' => '$total_sen'],
                'outstanding' => ['$sum' => ['$max' => [0, ['$subtract' => ['$total_sen', '$paid_sen']]]]],
            ]],
        ]);
    }

    /** @return list<array<string, mixed>> */
    private function paymentGroups(): array
    {
        return $this->aggregate('payments', [
            ['$match' => ['status' => 'verified'] + $this->inRange('verified_at')],
            ['$group' => ['_id' => $this->month('$verified_at'), 'sen' => ['$sum' => '$amount_sen']]],
        ]);
    }

    /** Days from placing an order to completing it, averaged over the orders completed from this range. */
    private function averageLeadDays(): ?float
    {
        $row = $this->aggregate('orders', [
            ['$match' => ['status' => 'completed'] + $this->inRange('created_at')],
            ['$addFields' => ['done' => ['$getField' => ['field' => 'at', 'input' => ['$arrayElemAt' => ['$status_history', -1]]]]]],
            ['$match' => ['done' => ['$type' => 'date']]],
            ['$group' => ['_id' => null, 'ms' => ['$avg' => ['$subtract' => ['$done', '$created_at']]]]],
        ])[0] ?? null;

        return $row === null ? null : round(((float) $row['ms']) / 86_400_000, 1);
    }

    /**
     * Units and value for each product on the orders that count, biggest value first.
     *
     * @return list<array{name: string, units: int, orders: int, value: float}>
     */
    private function products(): array
    {
        $rows = $this->aggregate('orders', [
            ['$match' => ['status' => ['$in' => self::VALUE_STATUSES]] + $this->inRange('created_at')],
            // An order saved before items existed is one item made from its own fields.
            ['$addFields' => ['line' => ['$cond' => [
                ['$gt' => [['$size' => ['$ifNull' => ['$items', []]]], 0]],
                '$items',
                [['product_name' => '$product_name', 'total_quantity' => '$total_quantity', 'subtotal_sen' => '$total_sen']],
            ]]]],
            ['$unwind' => '$line'],
            ['$group' => [
                '_id' => '$line.product_name',
                'units' => ['$sum' => '$line.total_quantity'],
                'orders' => ['$sum' => 1],
                'sen' => ['$sum' => '$line.subtotal_sen'],
            ]],
            ['$sort' => ['sen' => -1, '_id' => 1]],
            ['$limit' => 20],
        ]);

        return array_map(fn (array $row) => [
            'name' => (string) ($row['_id'] ?? 'Unknown'),
            'units' => (int) $row['units'],
            'orders' => (int) $row['orders'],
            'value' => Money::toRm((int) $row['sen']),
        ], $rows);
    }

    /**
     * @param  list<array<string, mixed>>  $pipeline
     * @return list<array<string, mixed>>
     */
    private function aggregate(string $collection, array $pipeline): array
    {
        /** @var Connection $connection */
        $connection = DB::connection('mongodb');
        // Inside a transaction (as in the tests) a read has to join its session to see the rows.
        $cursor = $connection->getCollection($collection)->aggregate($pipeline, ['session' => $connection->getSession()]);

        return array_map(
            fn (mixed $row) => $row instanceof \ArrayObject ? $row->getArrayCopy() : (array) $row,
            iterator_to_array($cursor, false),
        );
    }
}
