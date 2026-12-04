<?php

use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Support\OrderPricing;
use Illuminate\Validation\ValidationException;

/** A customer's post: only what they choose. Prices are the server's job. */
function pricingPayload(array $items, array $extra = []): array
{
    return [
        'due_date' => now()->addDays(14)->toDateString(),
        'items' => $items,
    ] + $extra;
}

function pricedItem(Product $product, array $sizes): array
{
    return ['product_id' => (string) $product->id, 'sizes' => $sizes];
}

test('the server prices the order from the catalog and ignores tampered values', function () {
    $customer = User::factory()->create();
    $product = Product::factory()->create(['base_price_sen' => 4000, 'deposit_rate' => 0.5]);

    $this->actingAs($customer)
        ->post(route('orders.store'), pricingPayload([
            pricedItem($product, ['M' => '2']) + ['base_price' => 0, 'subtotal' => 0, 'evil' => 'x', 'base_price_sen' => 1],
        ], [
            'total' => 1, 'deposit' => 0, 'remaining_balance' => 0, 'total_sen' => 1, 'total_quantity' => 1,
            'product_name' => 'Hacked',
        ]))
        ->assertRedirect(route('my-orders'));

    $raw = rawOrder();

    expect($raw['total_sen'])->toBe(8000)
        ->and($raw['deposit_sen'])->toBe(4000)
        ->and($raw['remaining_balance_sen'])->toBe(4000)
        ->and($raw['total_quantity'])->toBe(2)
        ->and($raw['product_name'])->toBe($product->name)
        ->and($raw)->not->toHaveKeys(['total', 'deposit', 'remaining_balance'])
        ->and($raw['items'][0])->toBe([
            'product_id' => (string) $product->id,
            'product_name' => $product->name,
            'sizes' => ['XS' => 0, 'S' => 0, 'M' => 2, 'L' => 0, 'XL' => 0, 'XXL' => 0],
            'total_quantity' => 2,
            'deposit_rate' => 0.5,
            'base_price_sen' => 4000,
            'subtotal_sen' => 8000,
        ]);
});

test('invalid orders are refused and nothing is stored', function (string $case) {
    $customer = User::factory()->create();
    $product = Product::factory()->create();
    $hidden = Product::factory()->unavailable()->create();

    $payload = match ($case) {
        'unknown product' => pricingPayload([['product_id' => '6b12f0b8391647272b022d4f', 'sizes' => ['M' => 1]]]),
        'malformed product id' => pricingPayload([['product_id' => 'zzz', 'sizes' => ['M' => 1]]]),
        'unavailable product' => pricingPayload([pricedItem($hidden, ['M' => 1])]),
        'unknown size' => pricingPayload([pricedItem($product, ['XXXL' => 1])]),
        'negative quantity' => pricingPayload([pricedItem($product, ['M' => -1])]),
        'fractional quantity' => pricingPayload([pricedItem($product, ['M' => 1.5])]),
        'text quantity' => pricingPayload([pricedItem($product, ['M' => 'many'])]),
        'all sizes zero' => pricingPayload([pricedItem($product, ['M' => 0, 'L' => 0])]),
        'too many of one size' => pricingPayload([pricedItem($product, ['M' => 1001])]),
        'no items' => pricingPayload([]),
        'one empty item among others' => pricingPayload([pricedItem($product, ['M' => 1]), pricedItem($product, ['L' => 0])]),
        'notes too long' => pricingPayload([pricedItem($product, ['M' => 1])], ['notes' => str_repeat('a', 2001)]),
    };

    $this->actingAs($customer)->post(route('orders.store'), $payload)->assertSessionHasErrors();

    expect(Order::query()->count())->toBe(0);
})->with([
    'unknown product', 'malformed product id', 'unavailable product', 'unknown size', 'negative quantity',
    'fractional quantity', 'text quantity', 'all sizes zero', 'too many of one size', 'no items',
    'one empty item among others', 'notes too long',
]);

test('the deposit is the sum of each products own rate', function () {
    $customer = User::factory()->create();
    $half = Product::factory()->create(['name' => 'Half', 'base_price_sen' => 4000, 'deposit_rate' => 0.5]);
    $third = Product::factory()->create(['name' => 'Third', 'base_price_sen' => 3000, 'deposit_rate' => 0.3]);

    $this->actingAs($customer)
        ->post(route('orders.store'), pricingPayload([pricedItem($half, ['M' => 2]), pricedItem($third, ['S' => 1])]))
        ->assertRedirect(route('my-orders'));

    $order = Order::query()->firstOrFail();

    expect($order->total_sen)->toBe(11000)
        ->and($order->deposit_sen)->toBe(4900)
        ->and($order->remaining_balance_sen)->toBe(6100)
        ->and($order->total_quantity)->toBe(3)
        ->and($order->product_name)->toBe('2 Products')
        ->and($order->product_id)->toBe((string) $half->id)
        ->and($order->items)->toHaveCount(2);
});

test('a price with sen is kept exactly', function () {
    $customer = User::factory()->create();
    $product = Product::factory()->create(['base_price_sen' => 3250, 'deposit_rate' => 0.5]);

    $this->actingAs($customer)->post(route('orders.store'), pricingPayload([pricedItem($product, ['M' => 3])]));

    $order = Order::query()->firstOrFail();

    expect($order->total_sen)->toBe(9750)
        ->and($order->deposit_sen)->toBe(4875)
        ->and($order->remaining_balance_sen)->toBe(4875);
});

test('a product with no deposit rate uses the default of one half', function () {
    $customer = User::factory()->create();
    $product = Product::factory()->create(['base_price_sen' => 4000]);
    DB::connection('mongodb')->table('products')->update(['deposit_rate' => null]);

    $this->actingAs($customer)->post(route('orders.store'), pricingPayload([pricedItem($product, ['M' => 1])]));

    expect(Order::query()->firstOrFail()->deposit_sen)->toBe(2000);
});

test('editing an order reprices it at the current catalog price', function () {
    $customer = User::factory()->create();
    $product = Product::factory()->create(['base_price_sen' => 4000, 'deposit_rate' => 0.5]);

    $this->actingAs($customer)->post(route('orders.store'), pricingPayload([pricedItem($product, ['M' => 2])]));
    $order = Order::query()->firstOrFail();
    $product->update(['base_price_sen' => 5000]);

    $this->actingAs($customer)
        ->put(route('orders.update', $order), pricingPayload([pricedItem($product, ['M' => 3])]))
        ->assertRedirect(route('my-orders'));

    $order->refresh();

    expect($order->total_sen)->toBe(15000)
        ->and($order->deposit_sen)->toBe(7500)
        ->and($order->total_quantity)->toBe(3);
});

test('OrderPricing quotes items and refuses what it cannot price', function () {
    $product = Product::factory()->create(['base_price_sen' => 2500, 'deposit_rate' => 0.4]);

    $quote = OrderPricing::quote([['product_id' => (string) $product->id, 'sizes' => ['S' => '2', 'L' => 1]]]);

    expect($quote['total_sen'])->toBe(7500)
        ->and($quote['deposit_sen'])->toBe(3000)
        ->and($quote['remaining_balance_sen'])->toBe(4500)
        ->and($quote['total_quantity'])->toBe(3)
        ->and($quote['product_name'])->toBe($product->name)
        ->and($quote['items'][0]['subtotal_sen'])->toBe(7500);

    expect(fn () => OrderPricing::quote([['product_id' => 'nope', 'sizes' => ['S' => 1]]]))
        ->toThrow(ValidationException::class);
});
