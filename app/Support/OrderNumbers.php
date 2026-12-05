<?php

namespace App\Support;

/**
 * Keeps order quantities and money as real numbers.
 *
 * The order form posts multipart data, so every value arrives as a string. Stored as
 * strings, "4" + "0" joins into "40" on the edit page and a total of RM140 turns into
 * RM140,000. Everything that reads or writes an order's numbers goes through here.
 * Money is whole sen.
 */
final class OrderNumbers
{
    /** The deposit rate used when a product does not set its own. */
    public const DEFAULT_DEPOSIT_RATE = 0.5;

    private const MONEY_FIELDS = ['total_sen', 'deposit_sen', 'remaining_balance_sen'];

    /**
     * Normalise an order's attributes for storage or for the edit page.
     * Non-numeric values become 0, so bad data can never turn into a bigger number.
     *
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    public static function order(array $attributes): array
    {
        return self::walk($attributes, strict: true);
    }

    /**
     * Convert only what is clearly a number and leave anything else for the validator
     * to reject, so "abc" is a 422 and not a quiet 0.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public static function coerceInput(array $input): array
    {
        return self::walk($input, strict: false);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private static function walk(array $data, bool $strict): array
    {
        if (array_key_exists('sizes', $data)) {
            $data['sizes'] = self::sizes($data['sizes'], $strict);
        }

        if (array_key_exists('total_quantity', $data)) {
            $data['total_quantity'] = self::int($data['total_quantity'], $strict);
        }

        foreach (self::MONEY_FIELDS as $field) {
            if (array_key_exists($field, $data) && $data[$field] !== null) {
                $data[$field] = self::int($data[$field], $strict);
            }
        }

        $items = self::array($data['items'] ?? null);

        if ($items !== null) {
            $data['items'] = array_map(fn ($item) => self::item($item, $strict), $items);
        }

        return $data;
    }

    private static function item(mixed $item, bool $strict): mixed
    {
        $item = self::array($item);

        if ($item === null) {
            return $item;
        }

        if (array_key_exists('sizes', $item)) {
            $item['sizes'] = self::sizes($item['sizes'], $strict);
        }

        if (array_key_exists('total_quantity', $item)) {
            $item['total_quantity'] = self::int($item['total_quantity'], $strict);
        }

        if (array_key_exists('size_prices', $item) && ($prices = self::array($item['size_prices'])) !== null) {
            $item['size_prices'] = array_map(fn ($sen) => self::int($sen, $strict), $prices);
        }

        foreach (['base_price_sen', 'subtotal_sen'] as $field) {
            if (array_key_exists($field, $item)) {
                $item[$field] = self::int($item[$field], $strict);
            }
        }

        return $item;
    }

    private static function sizes(mixed $sizes, bool $strict): mixed
    {
        $sizes = self::array($sizes);

        // A plain list holds size labels, not quantities. Leave it alone.
        if ($sizes === null || array_is_list($sizes)) {
            return $sizes;
        }

        return array_map(fn ($quantity) => self::int($quantity, $strict), $sizes);
    }

    private static function int(mixed $value, bool $strict): mixed
    {
        if (is_int($value)) {
            return $value;
        }

        if (is_numeric($value)) {
            $number = (float) $value;

            // 1.5 is not a quantity. Keep it as sent so validation can say so.
            return $strict ? (int) round($number) : ($number == floor($number) ? (int) $number : $value);
        }

        return $strict ? 0 : $value;
    }

    /**
     * @return array<int|string, mixed>|null
     */
    private static function array(mixed $value): ?array
    {
        if ($value instanceof \Traversable) {
            $value = iterator_to_array($value);
        }

        return is_array($value) ? $value : null;
    }
}
