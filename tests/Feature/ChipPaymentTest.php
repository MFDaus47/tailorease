<?php

use App\Models\AppNotification;
use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Http\Client\Factory;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

beforeEach(function () {
    config(['payment.chip.brand_id' => 'brand-1', 'payment.chip.secret_key' => 'secret-1']);
});

/** A CHIP purchase as CHIP's API returns it. */
function chipPurchase(string $status, int $sen, string $id = 'purchase-1'): array
{
    return ['id' => $id, 'status' => $status, 'purchase' => ['products' => [['name' => 'Deposit', 'price' => $sen, 'quantity' => 1]]]];
}

/** Replaces any earlier fake, since the first matching fake would otherwise keep answering. */
function chipFake(array $body = [], int $status = 200): void
{
    Http::swap(new Factory);
    Http::fake(['gate.chip-in.asia/*' => Http::response($body, $status)]);
}

function chipPending(Order $order, User $customer, array $extra = []): Payment
{
    return Payment::factory()->pending()->create([
        'order_id' => (string) $order->id,
        'method' => 'chip',
        'amount_sen' => (int) $order->deposit_sen,
        'submitted_by' => (string) $customer->id,
        'chip_purchase_id' => 'purchase-1',
        ...$extra,
    ]);
}

test('starting an online payment saves a pending payment and sends the customer to CHIP', function () {
    chipFake(['id' => 'purchase-1', 'checkout_url' => 'https://gate.chip-in.asia/p/purchase-1/', 'status' => 'created'], 201);
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    $this->actingAs($customer)->post(route('orders.payments.chip', $order), ['amount_sen' => 1])
        ->assertRedirect('https://gate.chip-in.asia/p/purchase-1/');

    $payment = Payment::query()->firstOrFail();

    expect($payment->method)->toBe('chip')
        ->and($payment->status)->toBe('pending')
        ->and($payment->amount_sen)->toBe((int) $order->deposit_sen)
        ->and($payment->chip_purchase_id)->toBe('purchase-1');

    Http::assertSent(fn (Request $request) => $request->hasHeader('Authorization', 'Bearer secret-1')
        && $request['brand_id'] === 'brand-1'
        && $request['purchase']['products'][0]['price'] === (int) $order->deposit_sen
        && $request['reference'] === (string) $payment->id);
});

test('online payment is unavailable until CHIP keys are set', function () {
    config(['payment.chip.brand_id' => null, 'payment.chip.secret_key' => null]);
    Http::swap(new Factory);
    Http::fake();
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    $this->actingAs($customer)->post(route('orders.payments.chip', $order))->assertRedirect(route('orders.payment-failed', $order));

    expect(Payment::query()->count())->toBe(0);
    Http::assertNothingSent();
    $this->actingAs($customer)->get(route('orders.checkout', $order))->assertInertia(fn ($page) => $page->where('chipEnabled', false));
});

test('a payment is removed when CHIP cannot be reached, so the customer can try again', function () {
    chipFake([], 500);
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    $this->actingAs($customer)->post(route('orders.payments.chip', $order))->assertRedirect(route('orders.payment-failed', $order));

    expect(Payment::query()->count())->toBe(0);
});

test('a paid callback verifies the payment and moves the order, once', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    $payment = chipPending($order, $customer);
    chipFake(chipPurchase('paid', (int) $order->deposit_sen));

    $this->post(route('chip.callback'), ['id' => 'purchase-1'])->assertNoContent();
    $this->post(route('chip.callback'), ['id' => 'purchase-1'])->assertNoContent();

    $order->refresh();

    expect($payment->fresh()->status)->toBe('verified')
        ->and($order->status)->toBe('deposit_paid')
        ->and(collect($order->status_history)->where('to', 'deposit_paid'))->toHaveCount(1)
        ->and(AppNotification::query()->where('user_id', (string) $customer->id)->where('order_id', (string) $order->id)->count())->toBe(1);
});

test('the callback is only a nudge: CHIP is asked, and an unpaid purchase changes nothing', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    $payment = chipPending($order, $customer);
    chipFake(chipPurchase('created', (int) $order->deposit_sen));

    $this->post(route('chip.callback'), ['id' => 'purchase-1', 'status' => 'paid'])->assertNoContent();

    expect($payment->fresh()->status)->toBe('pending')->and($order->fresh()->status)->toBe('accepted');
});

test('a callback for an unknown purchase asks CHIP nothing', function () {
    Http::swap(new Factory);
    Http::fake();

    $this->post(route('chip.callback'), ['id' => 'nope'])->assertNoContent();
    $this->post(route('chip.callback'), ['id' => ['x']])->assertNoContent();

    Http::assertNothingSent();
});

test('a paid purchase for the wrong amount is not accepted', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    $payment = chipPending($order, $customer);
    chipFake(chipPurchase('paid', 100));

    $this->post(route('chip.callback'), ['id' => 'purchase-1'])->assertNoContent();

    expect($payment->fresh()->status)->toBe('pending')->and($order->fresh()->status)->toBe('accepted');
});

test('an expired purchase frees the slot so the customer can pay again', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    $payment = chipPending($order, $customer);
    chipFake(chipPurchase('expired', (int) $order->deposit_sen));

    $this->post(route('chip.callback'), ['id' => 'purchase-1'])->assertNoContent();

    expect($payment->fresh()->status)->toBe('rejected')->and($payment->fresh()->active_key)->toBeNull();

    chipFake(['id' => 'purchase-2', 'checkout_url' => 'https://gate.chip-in.asia/p/purchase-2/'], 201);
    $this->actingAs($customer)->post(route('orders.payments.chip', $order))->assertRedirect('https://gate.chip-in.asia/p/purchase-2/');
});

test('returning from CHIP shows the result, and a not-yet-paid purchase goes back to checkout', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    chipPending($order, $customer);

    chipFake(chipPurchase('created', (int) $order->deposit_sen));
    $this->actingAs($customer)->get(route('orders.payments.chip-return', $order))->assertRedirect(route('orders.checkout', $order));

    chipFake(chipPurchase('paid', (int) $order->deposit_sen));
    $this->actingAs($customer)->get(route('orders.payments.chip-return', $order))->assertRedirect(route('orders.payment-success', $order));

    expect($order->fresh()->status)->toBe('deposit_paid');
});

test('chip:sync settles a payment whose callback never arrived', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    chipPending($order, $customer, ['created_at' => now()->subMinutes(10)]);
    chipFake(chipPurchase('paid', (int) $order->deposit_sen));

    $this->artisan('chip:sync')->assertSuccessful();

    expect($order->fresh()->status)->toBe('deposit_paid');
});

test('a customer can drop an unfinished online payment and pay another way', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    $payment = chipPending($order, $customer);
    chipFake(chipPurchase('created', (int) $order->deposit_sen));

    $this->actingAs($customer)->post(route('orders.payments.chip-cancel', $order))->assertRedirect(route('orders.checkout', $order));

    expect($payment->fresh()->status)->toBe('rejected');
    $this->actingAs($customer)->post(route('orders.payments.store', $order), ['kind' => 'deposit', 'method' => 'cash'])->assertRedirect(route('orders.payment-success', $order));
});

test('a tailor never sees or verifies an online payment', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    $payment = chipPending($order, $customer);

    $this->actingAs($tailor)->post(route('payments.verify', $payment))->assertForbidden();
    $this->actingAs($tailor)->post(route('payments.reject', $payment), ['reason' => 'No'])->assertForbidden();
    $this->actingAs($tailor)->get(route('payments.index'))->assertInertia(fn ($page) => $page->where('payments', []));

    expect($payment->fresh()->status)->toBe('pending');
});

test('coming back from CHIP is not held up by earlier tries', function () {
    chipFake(['status' => 'created']);
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    chipPending($order, $customer);

    // Started, cancelled and started again within a minute: the limit on starting payments is used up.
    for ($i = 0; $i < 6; $i++) {
        $last = $this->actingAs($customer)->post(route('orders.payments.store', $order), []);
    }

    expect($last->getStatusCode())->toBe(429);
    $this->actingAs($customer)->get(route('orders.payments.chip-return', $order))->assertRedirect(route('orders.checkout', $order));
});
