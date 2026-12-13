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

    /** The WhatsApp chat id for a stored number (`60123456789@c.us`), or null if it is not a Malaysian mobile. */
    public static function whatsappId(?string $phone): ?string
    {
        if ($phone === null || ! preg_match(self::PATTERN, $phone)) {
            return null;
        }

        $digits = ltrim($phone, '+');

        return (str_starts_with($digits, '0') ? '60'.substr($digits, 1) : $digits).'@c.us';
    }

    /** The last `$n` digits, so 012…, +6012… and 6012…@c.us all compare equal. Null if there are fewer. */
    public static function lastDigits(?string $phone, int $n = 9): ?string
    {
        $digits = preg_replace('/\D/', '', (string) $phone) ?? '';

        return strlen($digits) < $n ? null : substr($digits, -$n);
    }
}
