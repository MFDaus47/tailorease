<?php

namespace App\Support;

use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;

/**
 * The shop's own clock. Times are stored in UTC; anything a person reads, and any rule
 * that counts days, uses the shop's timezone (Asia/Kuala_Lumpur).
 */
class Shop
{
    public static function timezone(): string
    {
        return (string) config('tailorease.display_timezone');
    }

    /** Midnight at the start of the shop's current day. */
    public static function today(): Carbon
    {
        return Carbon::now(self::timezone())->startOfDay();
    }

    /** A stored time, moved to the shop's timezone for display or day-counting. */
    public static function local(?CarbonInterface $time): ?Carbon
    {
        return $time ? Carbon::instance($time)->setTimezone(self::timezone()) : null;
    }

    public static function format(?CarbonInterface $time, string $format): string
    {
        return self::local($time)?->format($format) ?? '';
    }
}
