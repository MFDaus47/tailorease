<?php

use App\Models\Order;
use App\Models\User;
use Illuminate\Support\Facades\DB;

function expectNumericOrder(mixed $raw): void
{
    expect($raw['total_quantity'])->toBeInt()->toBe(4)
        ->and($raw['total_sen'])->toBeInt()->toBe(14000)
        ->and($raw['deposit_sen'])->toBeInt()->toBe(7000)
        ->and($raw['remaining_balance_sen'])->toBeInt()->toBe(7000)
        ->and($raw['sizes']['M'])->toBeInt()->toBe(4)
        ->and($raw['sizes']['XS'])->toBeInt()->toBe(0)
        ->and($raw['items'][0]['total_quantity'])->toBeInt()->toBe(4)
        ->and($raw['items'][0]['sizes']['M'])->toBeInt()->toBe(4)
        ->and($raw['items'][0]['base_price_sen'])->toBeInt()->toBe(3500)
        ->and($raw['items'][0]['subtotal_sen'])->toBeInt()->toBe(14000);
}

/** Turn a stored order back into the string shape that older form posts left behind. */
function makeOrderStringy(): void
{
    DB::connection('mongodb')->table('orders')->update([
        'total_quantity' => '4',
        'total_sen' => '14000',
        'deposit_sen' => '7000',
        'remaining_balance_sen' => '7000',
        'sizes' => ['XS' => '0', 'S' => '0', 'M' => '4', 'L' => '0', 'XL' => '0', 'XXL' => '0'],
        'items.0.sizes' => ['XS' => '0', 'S' => '0', 'M' => '4', 'L' => '0', 'XL' => '0', 'XXL' => '0'],
        'items.0.total_quantity' => '4',
        'items.0.base_price_sen' => '3500',
        'items.0.subtotal_sen' => '14000',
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
            ->where('orderToEdit.total_sen', 14000)
            ->where('orderToEdit.total', 140)
            ->where('orderToEdit.deposit', 70)
            ->where('orderToEdit.items.0.sizes.M', 4)
            ->where('orderToEdit.items.0.total_quantity', 4)
            ->where('orderToEdit.items.0.base_price', 35)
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
