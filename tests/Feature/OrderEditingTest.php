<?php

use App\Models\AppNotification;
use App\Models\Design;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;

beforeEach(function () {
    $this->customer = User::factory()->create();
    $this->product = Product::factory()->create();
});

function editOrder(User $customer, Order $order, Product $product, array $sizes = ['M' => 3])
{
    return test()->actingAs($customer)->put(route('orders.update', $order), pricingPayload([pricedItem($product, $sizes)]));
}

test('the edit form does not open once the shop has accepted the order', function (string $status, bool $opens) {
    $order = Order::factory()->forCustomer($this->customer)->create(['status' => $status]);
    $response = $this->actingAs($this->customer)->get(route('orders.edit', $order));

    $opens
        ? $response->assertOk()->assertInertia(fn ($page) => $page->component('OrderForm'))
        : $response->assertRedirect(route('order-tracking', $order))->assertInertiaFlash('toast.type', 'error');
})->with([
    'pending' => ['pending', true],
    'rejected' => ['rejected', true],
    'accepted' => ['accepted', false],
    'in production' => ['in_production', false],
    'cancelled' => ['cancelled', false],
]);

test('coming back from the designer with a new design replaces the one on the order', function () {
    $old = Design::factory()->create(['user_id' => (string) $this->customer->id]);
    $new = Design::factory()->create(['user_id' => (string) $this->customer->id]);
    $order = Order::factory()->forCustomer($this->customer)->create(['design_id' => (string) $old->id]);

    $this->actingAs($this->customer)->get(route('orders.edit', $order))
        ->assertInertia(fn ($page) => $page->where('design.id', (string) $old->id));
    $this->actingAs($this->customer)->get(route('orders.edit', [$order, 'design' => (string) $new->id]))
        ->assertInertia(fn ($page) => $page->where('design.id', (string) $new->id));
});

test('the edit form says when a phone number is still needed', function () {
    $order = Order::factory()->forCustomer($this->customer)->create();
    $this->customer->update(['phone' => null]);

    $this->actingAs($this->customer)->get(route('orders.edit', $order))
        ->assertInertia(fn ($page) => $page->where('needsPhone', true));
});

test('changing a waiting order and sending a rejected one again are worded differently', function (string $status, string $toast, string $notice) {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($this->customer)->create(['status' => $status]);

    editOrder($this->customer, $order, $this->product)->assertSessionHas('success', $toast);

    expect(AppNotification::query()->where('user_id', (string) $tailor->id)->firstOrFail()->body)
        ->toBe("{$this->customer->name} {$notice} {$order->number}.");
})->with([
    'waiting' => ['pending', 'Your changes are saved.', 'changed'],
    'rejected' => ['rejected', 'Your order was sent again.', 'changed and sent again'],
]);

test('an edit is refused when the shop accepts the order while it is being saved', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($this->customer)->create(['total_quantity' => 1]);

    // The product is read while the edit is being priced, after the first status check.
    Product::retrieved(function () use ($order, $tailor): void {
        $fresh = Order::query()->findOrFail((string) $order->id);

        if ($fresh->status === 'pending') {
            $fresh->transitionTo('accepted', $tailor);
        }
    });

    editOrder($this->customer, $order, $this->product, ['M' => 40])->assertRedirect()->assertInertiaFlash('toast.type', 'error');

    expect($order->fresh()->status)->toBe('accepted')
        ->and($order->fresh()->total_quantity)->toBe(1);
});
