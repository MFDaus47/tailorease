<?php

namespace App\Support;

class OrderNumber
{
    public static function next(): string
    {
        return self::format(Counter::next('orders', 1000));
    }

    public static function format(int $sequence): string
    {
        return 'TE-'.str_pad((string) $sequence, 4, '0', STR_PAD_LEFT);
    }

    public static function setSequence(int $sequence): void
    {
        Counter::collection()->updateOne(
            ['_id' => 'orders'],
            ['$set' => ['seq' => $sequence]],
            ['upsert' => true],
        );
    }
}
