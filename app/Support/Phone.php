<?php

namespace App\Support;

/**
 * Malaysian mobile numbers, kept in one shape. People type 012-345 6789, +60 12 345 6789
 * or 0123456789; the shop stores the digits (with a leading + if one was typed).
 */
class Phone
{
    /** 01x then 7 or 8 more digits, optionally written with the country code 60 or +60. */
    public const PATTERN = '/^(\+?60|0)1[0-9]{8,9}$/';

    public static function normalise(mixed $value): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        $clean = preg_replace('/[\s\-().]/', '', $value);

        return $clean === '' || $clean === null ? null : $clean;
    }
}
