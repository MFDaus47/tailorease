<?php

use App\Models\Order;
use App\Models\Product;
use App\Models\User;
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

function expectNumericOrder(mixed $raw): void
{
    expect($raw['total_quantity'])->toBeInt()->toBe(4)
        ->and($raw['total'])->toBeFloat()->toBe(140.0)
        ->and($raw['deposit'])->toBeFloat()->toBe(70.0)
        ->and($raw['remaining_balance'])->toBeFloat()->toBe(70.0)
        ->and($raw['sizes']['M'])->toBeInt()->toBe(4)
        ->and($raw['sizes']['XS'])->toBeInt()->toBe(0)
        ->and($raw['items'][0]['total_quantity'])->toBeInt()->toBe(4)
        ->and($raw['items'][0]['sizes']['M'])->toBeInt()->toBe(4)
        ->and($raw['items'][0]['base_price'])->toBeFloat()->toBe(35.0)
        ->and($raw['items'][0]['subtotal'])->toBeFloat()->toBe(140.0);
}

/** Turn a stored order back into the string shape that older form posts left behind. */
function makeOrderStringy(): void
{
    DB::connection('mongodb')->table('orders')->update([
        'total_quantity' => '4',
        'total' => '140',
        'deposit' => '70',
        'remaining_balance' => '70',
        'sizes' => ['XS' => '0', 'S' => '0', 'M' => '4', 'L' => '0', 'XL' => '0', 'XXL' => '0'],
        'items.0.sizes' => ['XS' => '0', 'S' => '0', 'M' => '4', 'L' => '0', 'XL' => '0', 'XXL' => '0'],
        'items.0.total_quantity' => '4',
        'items.0.base_price' => '35',
        'items.0.subtotal' => '140',
    ]);
}

test('creating an order from string form values stores numbers', function () {
    $customer = User::factory()->create();

    $this->actingAs($customer)
        ->post(route('orders.store'), stringyOrderPayload(numbersProduct()))
        ->assertRedirect(route('my-orders'));

    expectNumericOrder(rawOrder());
});

test('updating an order from string form values stores numbers', function () {
    $customer = User::factory()->create();
    $product = numbersProduct();

    $this->actingAs($customer)->post(route('orders.store'), stringyOrderPayload($product));
    makeOrderStringy();
    $order = Order::query()->firstOrFail();

    $this->actingAs($customer)
        ->put(route('orders.update', $order), stringyOrderPayload($product))
        ->assertRedirect();

    expectNumericOrder(rawOrder());
});

test('the edit page gets numeric sizes and totals even for orders saved as strings', function () {
    $customer = User::factory()->create();

    $this->actingAs($customer)->post(route('orders.store'), stringyOrderPayload(numbersProduct()));
    makeOrderStringy();
    $order = Order::query()->firstOrFail();

    $this->actingAs($customer)
        ->get(route('orders.edit', $order))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('OrderForm')
            ->where('orderToEdit.id', (string) $order->id)
            ->where('orderToEdit.sizes.M', 4)
            ->where('orderToEdit.sizes.XS', 0)
            ->where('orderToEdit.total_quantity', 4)
            ->where('orderToEdit.total', 140)
            ->where('orderToEdit.deposit', 70)
            ->where('orderToEdit.items.0.sizes.M', 4)
            ->where('orderToEdit.items.0.total_quantity', 4)
            ->where('orderToEdit.items.0.subtotal', 140));
});

test('the migration converts stored string numbers and fills missing deposit rates', function () {
    $customer = User::factory()->create();
    $product = numbersProduct();

    $this->actingAs($customer)->post(route('orders.store'), stringyOrderPayload($product));
    makeOrderStringy();
    DB::connection('mongodb')->table('products')->update(['deposit_rate' => null]);

    $migration = require database_path('migrations/2026_12_05_000001_normalize_order_numbers.php');
    $migration->up();
    $migration->up(); // safe to run again

    expectNumericOrder(rawOrder());
    expect(rawRow('products')['deposit_rate'])->toBe(0.5);
});
