<?php

use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use App\Support\OrderFormatter;
use App\Support\Shop;

test('paid and owed come from verified payments, not from the stored balance', function () {
    $order = Order::factory()->depositPaid()->create(['total_sen' => 50_000]);
    Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => 10_000]);
    Payment::factory()->pending()->create(['order_id' => (string) $order->id, 'amount_sen' => 99_000, 'kind' => 'balance']);

    $data = OrderFormatter::forCustomer($order->fresh());

    expect($data['paid'])->toBe(100.0)
        ->and($data['owed'])->toBe(round(($order->total_sen - 10_000) / 100, 2));
});

test('a tailor cannot accept a pending order through the status route', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->pending()->create();

    $this->actingAs($tailor)
        ->post(route('all-orders.update-status', $order), ['status' => 'accepted'])
        ->assertRedirect();

    expect($order->fresh()->status)->toBe('pending');
});

test('a plain success flash reaches the page as a toast', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->withSession(['success' => 'Order placed.'])
        ->get(route('my-orders'))
        ->assertInertia(fn ($page) => $page->where('successMessage', 'Order placed.'));
});

test('the today screen lists late, due-soon and owing orders, and leaves finished ones out', function () {
    $tailor = User::factory()->tailor()->create();
    $today = Shop::today();

    $late = Order::factory()->inProduction()->create(['due_date' => $today->copy()->subDays(2)->toDateString()]);
    Order::factory()->completed()->create(['due_date' => $today->copy()->subDays(2)->toDateString()]);
    $soon = Order::factory()->depositPaid()->create(['due_date' => $today->copy()->addDays(3)->toDateString()]);
    $far = Order::factory()->depositPaid()->create(['due_date' => $today->copy()->addDays(30)->toDateString()]);
    $ready = Order::factory()->ready()->create(['due_date' => $today->copy()->addDays(1)->toDateString()]);
    Order::factory()->pending()->create(['due_date' => $today->copy()->addDays(30)->toDateString()]);

    $this->actingAs($tailor)->get(route('tailor.dashboard'))->assertInertia(fn ($page) => $page
        ->where('overdue', fn ($rows) => collect($rows)->pluck('id')->all() === [(string) $late->id])
        ->where('dueSoon', fn ($rows) => collect($rows)->pluck('id')->sort()->values()->all() === collect([(string) $soon->id, (string) $ready->id])->sort()->values()->all())
        ->where('owed', fn ($rows) => collect($rows)->pluck('id')->all() === [(string) $ready->id])
        ->has('decide', 1)
        ->where('paymentsTotal', 0));

    $pending = Payment::factory()->pending()->create(['order_id' => (string) $ready->id, 'amount_sen' => 5_000]);

    $this->actingAs($tailor)->get(route('tailor.dashboard'))->assertInertia(fn ($page) => $page
        ->where('paymentsTotal', 1)
        ->where('payments.0.id', (string) $pending->id)
        ->where('payments.0.orderId', (string) $ready->id));

    expect((string) $far->id)->not->toBeEmpty();
});

test('the order page tells a tailor the one step they can take, and a customer none', function () {
    $tailor = User::factory()->tailor()->create();
    $customer = User::factory()->create();
    $mine = Order::factory()->forCustomer($customer)->inProduction()->create();
    $pending = Order::factory()->forCustomer($customer)->pending()->create();

    $this->actingAs($tailor)->get(route('order-tracking', $mine))
        ->assertInertia(fn ($page) => $page->where('viewer.advanceTo', 'quality_check'));

    $this->actingAs($tailor)->get(route('order-tracking', $pending))
        ->assertInertia(fn ($page) => $page->where('viewer.advanceTo', null));

    $this->actingAs($customer)->get(route('order-tracking', $mine))
        ->assertInertia(fn ($page) => $page->where('viewer.advanceTo', null));
});

test('the active filter leaves out finished orders', function () {
    $tailor = User::factory()->tailor()->create();
    $open = Order::factory()->inProduction()->create();
    Order::factory()->completed()->create();
    Order::factory()->completed()->create(['status' => 'cancelled']);

    $this->actingAs($tailor)->get(route('all-orders', ['status' => 'active']))
        ->assertInertia(fn ($page) => $page
            ->where('orders', fn ($rows) => collect($rows)->pluck('id')->all() === [(string) $open->id])
            ->where('filters.status', 'active'));
});
