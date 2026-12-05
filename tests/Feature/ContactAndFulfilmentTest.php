<?php

use App\Models\Order;
use App\Models\Payment;
use App\Models\User;

function registration(array $overrides = []): array
{
    return [
        'name' => 'New Customer',
        'email' => 'new@example.com',
        'phone' => '0123456789',
        'password' => 'password',
        'password_confirmation' => 'password',
        'consent' => '1',
        ...$overrides,
    ];
}

test('a phone number is needed to register', function () {
    $this->post(route('register.store'), registration(['phone' => '']))->assertSessionHasErrors('phone');
    $this->post(route('register.store'), registration(['phone' => null]))->assertSessionHasErrors('phone');
    expect(User::query()->where('email', 'new@example.com')->exists())->toBeFalse();
});

test('only Malaysian mobile numbers are accepted', function (string $phone, bool $valid) {
    $response = $this->post(route('register.store'), registration(['phone' => $phone]));

    $valid ? $response->assertSessionHasNoErrors() : $response->assertSessionHasErrors('phone');
})->with([
    'local' => ['0123456789', true],
    'local, 10 digits after 01' => ['01123456789', true],
    'with country code' => ['+60123456789', true],
    'country code without plus' => ['60123456789', true],
    'with spaces and a dash' => ['012-345 6789', true],
    'a landline' => ['0312345678', false],
    'too short' => ['012345', false],
    'letters' => ['01abcdefghi', false],
    'a foreign number' => ['+6591234567', false],
]);

test('the number is stored without spaces or dashes, and the organisation is optional', function () {
    $this->post(route('register.store'), registration(['phone' => '012-345 6789', 'organisation' => 'Kelab Bola']));

    $user = User::query()->where('email', 'new@example.com')->firstOrFail();
    expect($user->phone)->toBe('0123456789')->and($user->organisation)->toBe('Kelab Bola');

    auth()->logout();
    $this->post(route('register.store'), registration(['email' => 'other@example.com']));
    expect(User::query()->where('email', 'other@example.com')->firstOrFail()->organisation)->toBeNull();
});

test('the profile page keeps phone and organisation', function () {
    $user = User::factory()->create();
    $profile = fn (array $data) => $this->actingAs($user)->patch(route('profile.update'), ['name' => $user->name, 'email' => $user->email, ...$data]);

    $profile(['phone' => 'nope'])->assertSessionHasErrors('phone');
    $profile(['phone' => '+60 12-345 6789', 'organisation' => 'Kelab Bola'])->assertSessionHasNoErrors();
    expect($user->fresh()->phone)->toBe('+60123456789')->and($user->fresh()->organisation)->toBe('Kelab Bola');

    $profile(['phone' => '0123456789', 'organisation' => ''])->assertSessionHasNoErrors();
    expect($user->fresh()->organisation)->toBeNull();
});

function orderFor(User $customer, array $extra = [])
{
    return test()->actingAs($customer)->post(route('orders.store'), [...stringyOrderPayload(numbersProduct()), ...$extra]);
}

test('an order is for pickup unless delivery is chosen', function () {
    $customer = User::factory()->create();

    orderFor($customer)->assertSessionHasNoErrors();
    expect(Order::query()->firstOrFail()->fulfilment)->toBe('pickup')->and(Order::query()->firstOrFail()->delivery_address)->toBeNull();
});

test('delivery needs an address and pickup forgets one', function () {
    $customer = User::factory()->create();

    orderFor($customer, ['fulfilment' => 'delivery'])->assertSessionHasErrors('delivery_address');
    orderFor($customer, ['fulfilment' => 'courier'])->assertSessionHasErrors('fulfilment');
    expect(Order::query()->count())->toBe(0);

    orderFor($customer, ['fulfilment' => 'delivery', 'delivery_address' => '1 Jalan Ampang, KL'])->assertSessionHasNoErrors();
    expect(Order::query()->firstOrFail()->delivery_address)->toBe('1 Jalan Ampang, KL');

    Order::query()->delete();
    orderFor($customer, ['fulfilment' => 'pickup', 'delivery_address' => 'ignored'])->assertSessionHasNoErrors();
    expect(Order::query()->firstOrFail()->delivery_address)->toBeNull();
});

function deliveryOrder(): Order
{
    return Order::factory()->create(['fulfilment' => 'delivery', 'delivery_address' => '1 Jalan Ampang, KL']);
}

test('the tailor can set a delivery fee when accepting, and it is added to the total', function () {
    $tailor = User::factory()->tailor()->create();
    $order = deliveryOrder();
    [$total, $deposit] = [(int) $order->total_sen, (int) $order->deposit_sen];

    $this->actingAs($tailor)->post(route('incoming.accept', $order), ['delivery_fee' => '15.50'])->assertSessionHasNoErrors();

    $order = $order->fresh();
    expect($order->status)->toBe('accepted')
        ->and($order->delivery_fee_sen)->toBe(1550)
        ->and($order->total_sen)->toBe($total + 1550)
        ->and($order->deposit_sen)->toBe($deposit)
        ->and($order->remaining_balance_sen)->toBe($total + 1550 - $deposit);
});

test('the delivery fee is optional and cannot be silly', function (mixed $fee, bool $valid) {
    $tailor = User::factory()->tailor()->create();
    $order = deliveryOrder();

    $response = $this->actingAs($tailor)->post(route('incoming.accept', $order), $fee === null ? [] : ['delivery_fee' => $fee]);

    $valid ? $response->assertSessionHasNoErrors() : $response->assertSessionHasErrors('delivery_fee');
    expect($order->fresh()->status)->toBe($valid ? 'accepted' : 'pending');
})->with([
    'none' => [null, true], 'zero' => ['0', true], 'negative' => ['-5', false], 'text' => ['abc', false], 'huge' => ['5000', false],
]);

test('a pickup order takes no delivery fee', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->create();

    $this->actingAs($tailor)->post(route('incoming.accept', $order), ['delivery_fee' => '10'])->assertSessionHasErrors('delivery_fee');
    expect($order->fresh()->status)->toBe('pending');
});

test('the balance the customer pays includes the delivery fee', function () {
    $tailor = User::factory()->tailor()->create();
    $order = deliveryOrder();
    $this->actingAs($tailor)->post(route('incoming.accept', $order), ['delivery_fee' => '20']);
    $order = $order->fresh();
    $order->transitionTo('deposit_paid');
    Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => (int) $order->deposit_sen]);
    $order->fresh()->transitionTo('in_production');
    $order->fresh()->transitionTo('quality_check');
    $order->fresh()->transitionTo('ready');

    $customer = $order->customer;
    $this->actingAs($customer)->get(route('orders.checkout', $order))
        ->assertInertia(fn ($page) => $page->where('kind', 'balance')->where('amount', ($order->total_sen - $order->deposit_sen) / 100));
});

test('the tailor sees the phone, organisation and how the order is delivered', function () {
    $customer = User::factory()->create(['phone' => '0123456789', 'organisation' => 'Kelab Bola']);
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->create(['fulfilment' => 'delivery', 'delivery_address' => '1 Jalan Ampang, KL']);

    $this->actingAs($tailor)->get(route('order-tracking', $order))->assertInertia(fn ($p) => $p
        ->where('order.customerPhone', '0123456789')
        ->where('order.organisation', 'Kelab Bola')
        ->where('order.fulfilment', 'delivery')
        ->where('order.deliveryAddress', '1 Jalan Ampang, KL'));

    $this->actingAs($tailor)->get(route('all-orders'))->assertInertia(fn ($p) => $p
        ->where('orders.0.customerPhone', '0123456789')->where('orders.0.fulfilment', 'delivery'));

    $csv = $this->actingAs($tailor)->get(route('all-orders.export'))->streamedContent();
    expect($csv)->toContain('Phone')->toContain('0123456789')->toContain('Kelab Bola')->toContain('delivery')->toContain('1 Jalan Ampang, KL');
});

test('a customer without a saved phone is asked for one before ordering', function () {
    $customer = User::factory()->create(['phone' => null]);

    $this->actingAs($customer)->get(route('order-form'))->assertInertia(fn ($p) => $p->where('needsPhone', true));
    orderFor($customer)->assertSessionHasErrors('phone');
    expect(Order::query()->count())->toBe(0);
});
