<?php

use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Support\Documents;
use App\Support\OrderPricing;
use Illuminate\Validation\ValidationException;

function tShirt(?array $sizes = null): Product
{
    return Product::factory()->create(['base_price_sen' => 3000, 'deposit_rate' => 0.5] + ($sizes === null ? [] : ['sizes' => $sizes]));
}

beforeEach(function () {
    $this->tailor = User::factory()->tailor()->create();
});

test('a product with no sizes of its own offers XS to XXL at the base price', function () {
    $product = tShirt();

    expect(collect($product->sizeList())->pluck('code')->all())->toBe(['XS', 'S', 'M', 'L', 'XL', 'XXL'])
        ->and(collect($product->sizeList())->sum('surcharge_sen'))->toBe(0)
        ->and(collect($product->sizeList())->firstWhere('code', 'M')['chest'])->toContain('38');

    $quote = OrderPricing::quote([['product_id' => (string) $product->id, 'sizes' => ['M' => 2, 'XXL' => 1]]]);
    expect($quote['total_sen'])->toBe(9000);
});

test('a size with a surcharge prices correctly, and the price of each size is kept', function () {
    $product = tShirt([['code' => 'M', 'surcharge_sen' => 0, 'chest' => '38-40"'], ['code' => '3XL', 'surcharge_sen' => 500, 'chest' => '54-56"']]);

    $quote = OrderPricing::quote([['product_id' => (string) $product->id, 'sizes' => ['M' => 2, '3XL' => 1]]]);

    expect($quote['total_sen'])->toBe(9500)
        ->and($quote['total_quantity'])->toBe(3)
        ->and($quote['deposit_sen'])->toBe(4750)
        ->and($quote['items'][0]['sizes'])->toBe(['M' => 2, '3XL' => 1])
        ->and($quote['items'][0]['size_prices'])->toBe(['M' => 3000, '3XL' => 3500])
        ->and($quote['items'][0]['subtotal_sen'])->toBe(9500);
});

test('a size the product does not offer is refused', function () {
    $product = tShirt([['code' => 'M', 'surcharge_sen' => 0, 'chest' => null]]);

    try {
        OrderPricing::quote([['product_id' => (string) $product->id, 'sizes' => ['XXL' => 1]]]);
        $this->fail('The size should have been refused.');
    } catch (ValidationException $e) {
        expect($e->errors())->toHaveKey('items.0.sizes.XXL');
    }
});

test('placing an order over http with an extra size works and an unknown one is a 422', function () {
    $product = tShirt([['code' => 'M', 'surcharge_sen' => 0, 'chest' => null], ['code' => '3XL', 'surcharge_sen' => 500, 'chest' => null]]);
    $customer = User::factory()->create();
    $payload = stringyOrderPayload($product);
    $payload['items'] = [['product_id' => (string) $product->id, 'sizes' => ['M' => '1', '3XL' => '1']]];

    $this->actingAs($customer)->post(route('orders.store'), $payload)->assertSessionHasNoErrors();
    expect((int) Order::query()->firstOrFail()->total_sen)->toBe(6500);

    $payload['items'][0]['sizes'] = ['S' => '1'];
    $this->actingAs($customer)->post(route('orders.store'), $payload)->assertSessionHasErrors('items.0.sizes.S');
});

test('the invoice lines use the price of each size', function () {
    $product = tShirt([['code' => 'M', 'surcharge_sen' => 0, 'chest' => null], ['code' => '3XL', 'surcharge_sen' => 500, 'chest' => null]]);
    $quote = OrderPricing::quote([['product_id' => (string) $product->id, 'sizes' => ['M' => 2, '3XL' => 1]]]);
    $order = Order::factory()->create($quote);

    $lines = (new ReflectionMethod(Documents::class, 'lines'))->invoke(null, $order);

    expect(collect($lines)->pluck('amount_sen', 'size')->all())->toBe(['M' => 6000, '3XL' => 3500])
        ->and(collect($lines)->sum('amount_sen'))->toBe((int) $order->total_sen);
});

test('the catalog and the order form are told each size, its surcharge and its chest', function () {
    tShirt([['code' => 'M', 'surcharge_sen' => 0, 'chest' => '38-40"'], ['code' => '3XL', 'surcharge_sen' => 500, 'chest' => '54-56"']]);

    $this->actingAs(User::factory()->create())->get(route('catalog'))->assertInertia(fn ($p) => $p
        ->where('products.0.sizes', fn ($sizes) => collect($sizes)->pluck('code')->all() === ['M', '3XL']
            && collect($sizes)->firstWhere('code', '3XL')['surcharge'] == 5
            && collect($sizes)->firstWhere('code', '3XL')['chest'] === '54-56"'));
});

test('the tailor sets the sizes of a product', function () {
    $form = ['name' => 'Tee', 'category' => 'Shirts', 'base_price' => '30', 'deposit_rate' => '0.5', 'available' => '1'];
    $sizes = [['code' => 'm', 'surcharge' => '0', 'chest' => '38-40"'], ['code' => '3XL', 'surcharge' => '5', 'chest' => '']];

    $this->actingAs($this->tailor)->post(route('products.store'), $form + ['sizes' => $sizes])->assertSessionHasNoErrors();

    $product = Product::query()->where('name', 'Tee')->firstOrFail();
    expect($product->sizeList())->toBe([
        ['code' => 'M', 'surcharge_sen' => 0, 'chest' => '38-40"'],
        ['code' => '3XL', 'surcharge_sen' => 500, 'chest' => null],
    ]);
});

test('bad size lists are refused', function (array $sizes, string $error) {
    $form = ['name' => 'Tee', 'category' => 'Shirts', 'base_price' => '30', 'deposit_rate' => '0.5', 'available' => '1'];

    $this->actingAs($this->tailor)->post(route('products.store'), $form + ['sizes' => $sizes])->assertSessionHasErrors($error);
    expect(Product::query()->where('name', 'Tee')->exists())->toBeFalse();
})->with([
    'a repeated code' => [[['code' => 'M', 'surcharge' => '0'], ['code' => 'm', 'surcharge' => '0']], 'sizes.1.code'],
    'a code with odd characters' => [[['code' => 'M<b>', 'surcharge' => '0']], 'sizes.0.code'],
    'a negative surcharge' => [[['code' => 'M', 'surcharge' => '-1']], 'sizes.0.surcharge'],
    'an enormous surcharge' => [[['code' => 'M', 'surcharge' => '9999']], 'sizes.0.surcharge'],
    'no sizes at all' => [[], 'sizes'],
]);

test('editing a product does not reprice an order already placed', function () {
    $product = tShirt();
    $quote = OrderPricing::quote([['product_id' => (string) $product->id, 'sizes' => ['M' => 1]]]);
    $order = Order::factory()->create($quote);

    $this->actingAs($this->tailor)->put(route('products.update', $product), ['name' => $product->name, 'category' => 'Shirts', 'base_price' => '99', 'deposit_rate' => '0.5', 'available' => '1', 'sizes' => [['code' => 'M', 'surcharge' => '9']]])->assertSessionHasNoErrors();

    expect((int) $order->fresh()->total_sen)->toBe(3000);
});
