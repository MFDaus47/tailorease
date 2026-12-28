<?php

namespace App\Support;

use App\Models\Product;
use Illuminate\Validation\ValidationException;

/**
 * Prices an order from the catalog. The customer chooses products and quantities; every
 * price, subtotal, deposit and total comes from here, never from the request.
 */
final class OrderPricing
{
    public const MAX_PER_SIZE = 1000;

    /**
     * @param  array<int, mixed>  $items  Each `{product_id, sizes: {size: quantity}, players?: [{name, number, size}]}`
     * @return array{
     *     product_id: string, product_name: string, sizes: array<string, int>, total_quantity: int,
     *     total_sen: int, deposit_sen: int, remaining_balance_sen: int, items: array<int, array<string, mixed>>
     * }
     *
     * @throws ValidationException
     */
    public static function quote(array $items): array
    {
        $items = array_values($items);

        if ($items === []) {
            throw ValidationException::withMessages(['items' => 'Add at least one product.']);
        }

        $products = self::products($items);
        $lines = [];
        $total = 0;
        $depositShare = 0.0;

        foreach ($items as $index => $item) {
            $item = is_array($item) ? $item : [];
            $product = $products[(string) ($item['product_id'] ?? '')] ?? null;

            if (! $product || ! in_array($product->available, [true, 1], true) || $product->archived_at !== null) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => 'This product is not available.']);
            }

            // A team list decides the quantities. Whatever sizes came with it are not looked at.
            $players = isset($item['players'])
                ? TeamList::parse($item['players'], array_column($product->sizeList(), 'code'), "items.{$index}.players")
                : [];
            $sizes = self::sizes($players !== [] ? TeamList::sizes($players, array_column($product->sizeList(), 'code')) : ($item['sizes'] ?? null), $index, $product);
            $quantity = array_sum($sizes);
            $unit = (int) $product->base_price_sen;
            $rate = (float) ($product->deposit_rate ?? OrderNumbers::DEFAULT_DEPOSIT_RATE);

            // Each size has its own price: the base price plus that size's surcharge.
            $prices = [];
            $subtotal = 0;

            foreach ($product->sizeList() as $entry) {
                $prices[$entry['code']] = $unit + $entry['surcharge_sen'];
                $subtotal += $sizes[$entry['code']] * $prices[$entry['code']];
            }

            $total += $subtotal;
            $depositShare += $subtotal * $rate;
            $lines[] = [
                'product_id' => (string) $product->id,
                'product_name' => (string) $product->name,
                'sizes' => $sizes,
                'total_quantity' => $quantity,
                'deposit_rate' => $rate,
                'base_price_sen' => $unit,
                'size_prices' => $prices,
                'subtotal_sen' => $subtotal,
                ...($players !== [] ? ['players' => $players] : []),
            ];
        }

        $deposit = (int) round(round($depositShare, 4));

        return [
            'product_id' => $lines[0]['product_id'],
            'product_name' => count($lines) > 1 ? count($lines).' Products' : $lines[0]['product_name'],
            'sizes' => $lines[0]['sizes'],
            'total_quantity' => array_sum(array_column($lines, 'total_quantity')),
            'total_sen' => $total,
            'deposit_sen' => $deposit,
            'remaining_balance_sen' => $total - $deposit,
            'items' => $lines,
        ];
    }

    /**
     * @param  array<int, mixed>  $items
     * @return array<string, Product>
     */
    private static function products(array $items): array
    {
        $ids = collect($items)
            ->map(fn ($item) => is_array($item) ? ($item['product_id'] ?? null) : null)
            ->filter(fn ($id) => is_string($id) && $id !== '')
            ->unique()
            ->values()
            ->all();

        return Product::query()->whereIn('_id', $ids)->get()->keyBy(fn (Product $product) => (string) $product->id)->all();
    }

    /**
     * Every size the product offers is listed, in order, as a whole number from 0 to MAX_PER_SIZE.
     *
     * @return array<string, int>
     */
    private static function sizes(mixed $given, int $index, Product $product): array
    {
        $field = "items.{$index}.sizes";

        if (! is_array($given)) {
            throw ValidationException::withMessages([$field => 'Choose at least one size.']);
        }

        $offered = array_column($product->sizeList(), 'code');
        $sizes = array_fill_keys($offered, 0);

        foreach ($given as $size => $quantity) {
            if (! in_array((string) $size, $offered, true)) {
                throw ValidationException::withMessages(["{$field}.{$size}" => 'This size is not offered.']);
            }

            $number = is_numeric($quantity) ? (float) $quantity : null;

            if ($number === null || $number != floor($number) || $number < 0 || $number > self::MAX_PER_SIZE) {
                throw ValidationException::withMessages(["{$field}.{$size}" => 'Use a whole number from 0 to '.self::MAX_PER_SIZE.'.']);
            }

            $sizes[$size] = (int) $number;
        }

        if (array_sum($sizes) < 1) {
            throw ValidationException::withMessages([$field => 'Choose at least one piece.']);
        }

        return $sizes;
    }
}
