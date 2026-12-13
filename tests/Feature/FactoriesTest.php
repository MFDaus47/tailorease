<?php

use App\Models\Design;
use App\Models\Message;
use App\Models\Order;
use App\Models\Payment;
use App\Models\Product;
use App\Models\User;

test('fifty orders can be made at once with numeric fields', function () {
    $orders = Order::factory()->count(50)->create();

    expect($orders)->toHaveCount(50)
        ->and(Order::query()->count())->toBe(50)
        ->and($orders->pluck('number')->unique())->toHaveCount(50);

    $raw = rawOrder();

    expect($raw['total_quantity'])->toBeInt()
        ->and($raw['total_sen'])->toBeInt()
        ->and($raw['sizes']['M'])->toBeInt()
        ->and($raw['items'][0]['subtotal_sen'])->toBeInt();
});

test('order states set the status', function (string $state, string $status) {
    expect(Order::factory()->{$state}()->create()->status)->toBe($status);
})->with([
    ['pending', 'pending'],
    ['accepted', 'accepted'],
    ['depositPaid', 'deposit_paid'],
    ['inProduction', 'in_production'],
    ['qualityCheck', 'quality_check'],
    ['ready', 'ready'],
    ['completed', 'completed'],
    ['rejected', 'rejected'],
]);

test('an order can be made for a customer and a product', function () {
    $customer = User::factory()->create();
    $product = Product::factory()->create(['base_price_sen' => 4000, 'deposit_rate' => 0.25]);

    $order = Order::factory()->forCustomer($customer)->forProduct($product, ['M' => 3])->create();

    expect((string) $order->customer_id)->toBe((string) $customer->id)
        ->and($order->total_quantity)->toBe(3)
        ->and($order->total_sen)->toBe(12000)
        ->and($order->deposit_sen)->toBe(3000)
        ->and($order->remaining_balance_sen)->toBe(9000)
        ->and($order->items[0]['product_id'])->toBe((string) $product->id);
});

test('a multi item order carries two items and matching totals', function () {
    $order = Order::factory()->multiItem()->create();

    expect($order->items)->toHaveCount(2)
        ->and($order->total_quantity)->toBe(array_sum(array_column($order->items, 'total_quantity')))
        ->and($order->total_sen)->toBe(array_sum(array_column($order->items, 'subtotal_sen')));
});

test('payments, messages, designs and tailors have factories', function () {
    $order = Order::factory()->create();

    expect(Payment::factory()->create(['order_id' => (string) $order->id])->amount_sen)->toBeInt()
        ->and(Message::factory()->create(['order_id' => (string) $order->id])->body)->toBeString()
        ->and(Design::factory()->create()->name)->toBeString()
        ->and(User::factory()->tailor()->create()->role)->toBe('tailor');
});
