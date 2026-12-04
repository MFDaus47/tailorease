<?php

namespace App\Support;

/**
 * Money is stored as whole sen (RM 1.00 = 100) so totals never drift by a fraction of a sen.
 * Ringgit as a number with two decimals only appears at the edge: forms in, pages out.
 */
final class Money
{
    /** Ringgit (a number or a string such as "32.50") to whole sen. */
    public static function toSen(mixed $rm): int
    {
        // The inner round() removes float noise: 1.005 * 100 is 100.49999999999999.
        return (int) round(round((float) $rm * 100, 4));
    }

    public static function toRm(int $sen): float
    {
        return round($sen / 100, 2);
    }

    public static function format(int $sen): string
    {
        return 'RM '.number_format($sen / 100, 2);
    }

    /** A share of an amount, such as a deposit rate of 0.3, rounded to a whole sen. */
    public static function rate(int $sen, float $rate): int
    {
        return (int) round(round($sen * $rate, 4));
    }
}
