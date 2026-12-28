<?php

use App\Models\AppNotification;
use App\Models\Order;
use App\Models\Payment;
use App\Models\User;

function cancelOrder(User $by, Order $order, array $data = ['reason' => 'Changed my mind'])
{
    return test()->actingAs($by)->post(route('orders.cancel', $order), $data);
}

test('who may cancel in which status', function (string $status, bool $customerMay, bool $tailorMay) {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();

    $mine = Order::factory()->forCustomer($customer)->create(['status' => $status]);
    $response = cancelOrder($customer, $mine);
    $customerMay ? $response->assertSessionHasNoErrors()->assertRedirect() : $response->assertStatus(409);
    expect($mine->fresh()->status)->toBe($customerMay ? 'cancelled' : $status);

    $theirs = Order::factory()->forCustomer($customer)->create(['status' => $status]);
    $response = cancelOrder($tailor, $theirs, ['reason' => 'Cannot make it']);
    $tailorMay ? $response->assertSessionHasNoErrors()->assertRedirect() : $response->assertStatus(409);
    expect($theirs->fresh()->status)->toBe($tailorMay ? 'cancelled' : $status);
})->with([
    'pending' => ['pending', true, true],
    'accepted' => ['accepted', true, true],
    'deposit_paid' => ['deposit_paid', false, true],
    'in_production' => ['in_production', false, true],
    'quality_check' => ['quality_check', false, true],
    'ready' => ['ready', false, true],
    'completed' => ['completed', false, false],
    'rejected' => ['rejected', false, false],
    'cancelled' => ['cancelled', false, false],
]);

test('a reason is required', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->create();

    cancelOrder($customer, $order, [])->assertSessionHasErrors('reason');
    expect($order->fresh()->status)->toBe('pending');
});

test('another customer cannot cancel it', function () {
    $order = Order::factory()->create();

    cancelOrder(User::factory()->create(), $order)->assertNotFound();
    expect($order->fresh()->status)->toBe('pending');
});

test('the cancellation is recorded with who, why and when', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    cancelOrder($customer, $order, ['reason' => 'Found it cheaper']);

    $order = $order->fresh();
    $last = collect($order->status_history)->last();
    expect($order->status)->toBe('cancelled')
        ->and($order->cancellation_reason)->toBe('Found it cheaper')
        ->and($order->cancelled_by)->toBe('customer')
        ->and($last['to'])->toBe('cancelled')
        ->and($last['by_role'])->toBe('customer')
        ->and($last['note'])->toBe('Found it cheaper');
});

test('a customer cancelling tells the tailor and a tailor cancelling tells the customer', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();

    $first = Order::factory()->forCustomer($customer)->create();
    cancelOrder($customer, $first);
    expect(AppNotification::query()->where('user_id', (string) $tailor->id)->where('order_id', (string) $first->id)->count())->toBe(1);

    $second = Order::factory()->forCustomer($customer)->create();
    cancelOrder($tailor, $second, ['reason' => 'Out of fabric']);
    $note = AppNotification::query()->where('user_id', (string) $customer->id)->where('order_id', (string) $second->id)->first();
    expect($note->body)->toEndWith('was cancelled by the shop. Out of fabric.');
});

test('a reason that already ends its sentence is not given a second full stop', function (string $reason, string $shown) {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->create();

    cancelOrder(User::factory()->tailor()->create(), $order, ['reason' => $reason]);

    expect(AppNotification::query()->where('user_id', (string) $customer->id)->sole()->body)->toEndWith($shown);
})->with([
    ['We are out of this fabric.', 'by the shop. We are out of this fabric.'],
    ['Out of fabric', 'by the shop. Out of fabric.'],
]);

test('a payment still waiting for the tailor is closed when the order is cancelled', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    $payment = Payment::factory()->pending()->create(['order_id' => (string) $order->id]);

    cancelOrder($customer, $order);

    expect($payment->fresh()->status)->toBe(Payment::REJECTED)->and($payment->fresh()->note)->toContain('cancelled');
});

test('money already verified has to be settled by the tailor', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->depositPaid()->create();
    $paid = (int) $order->deposit_sen;
    Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => $paid]);

    cancelOrder($tailor, $order, ['reason' => 'Out of fabric'])->assertSessionHasErrors('settlement');
    expect($order->fresh()->status)->toBe('deposit_paid');

    cancelOrder($tailor, $order, ['reason' => 'Out of fabric', 'settlement' => 'refund'])->assertSessionHasNoErrors();
    $order = $order->fresh();
    expect($order->status)->toBe('cancelled')->and($order->refund_due_sen)->toBe($paid)->and($order->forfeited_sen)->toBe(0);
});

test('a tailor can keep the deposit, and the order says so', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->depositPaid()->create();
    $paid = (int) $order->deposit_sen;
    Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => $paid]);

    cancelOrder($tailor, $order, ['reason' => 'Customer stopped replying', 'settlement' => 'forfeit']);

    $order = $order->fresh();
    expect($order->refund_due_sen)->toBe(0)->and($order->forfeited_sen)->toBe($paid);
});

test('no settlement is asked for when nothing was paid', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->accepted()->create();

    cancelOrder($tailor, $order, ['reason' => 'Out of fabric'])->assertSessionHasNoErrors();
    expect($order->fresh()->status)->toBe('cancelled');
});

test('the order page offers cancel only where it is allowed', function (string $status, bool $customerSees, bool $tailorSees) {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->create(['status' => $status]);

    $this->actingAs($customer)->get(route('order-tracking', $order))->assertInertia(fn ($p) => $p->where('viewer.canCancel', $customerSees));
    $this->actingAs($tailor)->get(route('order-tracking', $order))->assertInertia(fn ($p) => $p->where('viewer.canCancel', $tailorSees));
})->with([
    ['pending', true, true], ['accepted', true, true], ['deposit_paid', false, true], ['ready', false, true],
    ['completed', false, false], ['rejected', false, false], ['cancelled', false, false],
]);

test('a cancelled order is final and earns nothing', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    cancelOrder($customer, $order);

    $this->actingAs($customer)->put(route('orders.update', $order), stringyOrderPayload(numbersProduct()))->assertRedirect()->assertInertiaFlash('toast.type', 'error');
    $this->actingAs($tailor)->post(route('all-orders.update-status', $order), ['status' => 'accepted'])->assertRedirect()->assertInertiaFlash('toast.type', 'error');
    $this->actingAs($customer)->post(route('orders.cancel', $order), ['reason' => 'again'])->assertStatus(409);

    $this->actingAs($tailor)->get(route('reports'))->assertInertia(fn ($page) => $page->where('totals.orderValue', fn ($value) => $value == 0));
});

test('a customer with only cancelled orders can delete the account', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->create();
    cancelOrder($customer, $order);

    expect($customer->fresh()->deletionBlockedReason())->toBeNull();
});

test('the tailor can mark a refund as paid once, and the customer is told', function () {
    Notification::fake();
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->depositPaid()->create();
    Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => 5000]);
    cancelOrder($tailor, $order, ['reason' => 'No fabric', 'settlement' => 'refund'])->assertSessionHasNoErrors();
    expect($order->fresh()->refund_due_sen)->toBe(5000)->and($order->fresh()->refunded_at)->toBeNull();

    $this->actingAs($customer)->post(route('orders.refund-paid', $order))->assertForbidden();
    $this->actingAs($tailor)->post(route('orders.refund-paid', $order))->assertRedirect();

    expect($order->fresh()->refunded_at)->not->toBeNull()->and($order->fresh()->refunded_by)->toBe((string) $tailor->id);
    expect(AppNotification::query()->where('user_id', (string) $customer->id)->where('title', 'Refund sent')->count())->toBe(1);

    $stamp = $order->fresh()->refunded_at;
    $this->actingAs($tailor)->post(route('orders.refund-paid', $order))->assertRedirect();
    expect($order->fresh()->refunded_at->equalTo($stamp))->toBeTrue()
        ->and(AppNotification::query()->where('title', 'Refund sent')->count())->toBe(1);
});

test('a refund cannot be marked paid when none is owed', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->create(['status' => 'cancelled', 'refund_due_sen' => 0]);

    $this->actingAs($tailor)->post(route('orders.refund-paid', $order))->assertRedirect();

    expect($order->fresh()->refunded_at)->toBeNull();
});

test('the tailor dashboard lists refunds still to send, and drops them once sent', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->create(['status' => 'cancelled', 'refund_due_sen' => 5000]);
    Order::factory()->create(['status' => 'cancelled', 'refund_due_sen' => 0]);

    $this->actingAs($tailor)->get(route('tailor.dashboard'))->assertInertia(fn ($page) => $page
        ->has('refunds', 1)
        ->where('refunds.0.id', (string) $order->id)
        ->where('refunds.0.refundDue', 50));

    $this->actingAs($tailor)->post(route('orders.refund-paid', $order));

    $this->actingAs($tailor)->get(route('tailor.dashboard'))->assertInertia(fn ($page) => $page->has('refunds', 0));
});
