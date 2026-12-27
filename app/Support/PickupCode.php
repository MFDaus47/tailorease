<?php

namespace App\Support;

use App\Models\Order;

/**
 * The six digits a customer shows at the counter. It only finds the order: completing it
 * still needs the payment check. No two waiting orders share one, and it is cleared once
 * the order is completed or cancelled.
 */
class PickupCode
{
    public static function next(): string
    {
        do {
            $code = str_pad((string) random_int(0, 999_999), 6, '0', STR_PAD_LEFT);
        } while (Order::query()->where('pickup_code', $code)->exists());

        return $code;
    }
}
