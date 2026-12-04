<?php

use App\Models\Product;
use Illuminate\Support\Facades\DB;

function numbersProduct(): Product
{
    return Product::create([
        'name' => 'Numbers Shirt',
        'description' => 'A shirt',
        'category' => 'Shirts',
        'image_path' => '/products-images/test.jpg',
        'base_price' => 35,
        'deposit_rate' => 0.5,
        'available' => true,
        'rating' => 4,
    ]);
}

/** What the order form really sends: multipart, so every scalar is a string. */
function stringyOrderPayload(Product $product): array
{
    return [
        'product_id' => (string) $product->id,
        'product_name' => $product->name,
        'sizes' => ['XS' => '0', 'S' => '0', 'M' => '4', 'L' => '0', 'XL' => '0', 'XXL' => '0'],
        'total_quantity' => '4',
        'total' => '140',
        'deposit' => '70',
        'remaining_balance' => '70',
        'due_date' => now()->addDays(14)->toDateString(),
        'items' => [[
            'product_id' => (string) $product->id,
            'product_name' => $product->name,
            'sizes' => ['XS' => '0', 'S' => '0', 'M' => '4', 'L' => '0', 'XL' => '0', 'XXL' => '0'],
            'total_quantity' => '4',
            'base_price' => '35',
            'subtotal' => '140',
        ]],
    ];
}

/**
 * The first document of a collection as MongoDB holds it, with no model casts in the way.
 * The query builder is used because it runs inside the test transaction. JSON keeps the
 * difference between 4, 4.0 and "4".
 */
function rawRow(string $table): array
{
    return json_decode(json_encode(DB::connection('mongodb')->table($table)->first(), JSON_PRESERVE_ZERO_FRACTION), true);
}

function rawOrder(): array
{
    return rawRow('orders');
}
