<?php

namespace App\Support;

class OrderStatus
{
    public const FLOW = [
        'pending' => 'accepted',
        'accepted' => 'deposit_paid',
        'deposit_paid' => 'in_production',
        'in_production' => 'quality_check',
        'quality_check' => 'ready',
        'ready' => 'completed',
    ];

    public static function canAdvance(string $from, string $to): bool
    {
        return (self::FLOW[$from] ?? null) === $to;
    }

    /**
     * Every move an order may make: one step forward, a pending order rejected, and a
     * rejected order sent back to pending when the customer edits and resubmits it.
     */
    public static function canTransition(string $from, string $to): bool
    {
        return self::canAdvance($from, $to)
            || ($from === 'pending' && $to === 'rejected')
            || ($from === 'rejected' && $to === 'pending');
    }

    public static function next(string $from): ?string
    {
        return self::FLOW[$from] ?? null;
    }
}
