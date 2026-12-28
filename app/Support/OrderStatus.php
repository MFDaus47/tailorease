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

    /** Every status an order can have. */
    public const ALL = ['pending', 'accepted', 'deposit_paid', 'in_production', 'quality_check', 'ready', 'completed', 'rejected', 'cancelled'];

    /** An order in one of these has nothing left to do. Every other status is work in progress. */
    public const FINISHED = ['completed', 'rejected', 'cancelled'];

    public static function isActive(string $status): bool
    {
        return ! in_array($status, self::FINISHED, true);
    }

    public static function canAdvance(string $from, string $to): bool
    {
        return (self::FLOW[$from] ?? null) === $to;
    }

    /** The customer can still change their mind before paying; after the deposit only the tailor can stop an order. */
    public const CUSTOMER_CAN_CANCEL = ['pending', 'accepted'];

    public static function canCancel(string $status, bool $byTailor): bool
    {
        return $byTailor ? self::isActive($status) : in_array($status, self::CUSTOMER_CAN_CANCEL, true);
    }

    /** The customer can change an order until the shop accepts it. A rejected one can be changed and sent again. */
    public const CUSTOMER_CAN_EDIT = ['pending', 'rejected'];

    public static function canEdit(string $status): bool
    {
        return in_array($status, self::CUSTOMER_CAN_EDIT, true);
    }

    /**
     * Every move an order may make: one step forward, a pending order rejected, a rejected
     * order sent back to pending when the customer edits and resubmits it, and any order
     * still in progress cancelled.
     */
    public static function canTransition(string $from, string $to): bool
    {
        return self::canAdvance($from, $to)
            || ($from === 'pending' && $to === 'rejected')
            || ($from === 'rejected' && $to === 'pending')
            || ($to === 'cancelled' && self::isActive($from));
    }

    public static function next(string $from): ?string
    {
        return self::FLOW[$from] ?? null;
    }
}
