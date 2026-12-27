<?php

use App\Exceptions\InvalidOrderTransition;
use App\Exceptions\StaleOrderTransition;
use App\Models\AppNotification;
use App\Models\Order;
use App\Models\Payment;
use App\Models\Product;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/** The history as plain arrays: from, to, role and note. */
function historyOf(Order $order): array
{
    return collect($order->fresh()->status_history)
        ->map(fn ($entry) => [
            'from' => $entry['from'],
            'to' => $entry['to'],
            'role' => $entry['by_role'],
            'note' => $entry['note'],
        ])
        ->all();
}

test('an order starts its history when it is created', function () {
    Carbon::setTestNow('2026-12-05 03:00:00');
    $customer = User::factory()->create();
    $product = Product::factory()->create();

    $this->actingAs($customer)->post(route('orders.store'), pricingPayload([pricedItem($product, ['M' => 1])]));

    $order = Order::query()->firstOrFail();
    $entry = $order->status_history[0];

    expect($order->status_history)->toHaveCount(1)
        ->and($entry['from'])->toBeNull()
        ->and($entry['to'])->toBe('pending')
        ->and($entry['by_user_id'])->toBe((string) $customer->id)
        ->and($entry['by_role'])->toBe('customer')
        ->and(Carbon::instance($entry['at']->toDateTime())->toIso8601String())->toBe('2026-12-05T03:00:00+00:00');
});

test('each step of the lifecycle adds exactly one entry with its time', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->create();
    $order->update(['status_history' => []]);

    $steps = ['accepted', 'deposit_paid', 'in_production', 'quality_check', 'ready', 'completed'];

    foreach ($steps as $index => $status) {
        Carbon::setTestNow(Carbon::parse('2026-12-05 01:00:00')->addHours($index));
        $order->transitionTo($status, $tailor);

        $entries = $order->fresh()->status_history;
        expect($entries)->toHaveCount($index + 1)
            ->and($entries[$index]['to'])->toBe($status)
            ->and($entries[$index]['by_user_id'])->toBe((string) $tailor->id)
            ->and($entries[$index]['by_role'])->toBe('tailor')
            ->and(Carbon::instance($entries[$index]['at']->toDateTime())->toIso8601String())
            ->toBe(Carbon::parse('2026-12-05 01:00:00')->addHours($index)->toIso8601String());
    }

    expect($order->fresh()->status)->toBe('completed');
});

test('an invalid transition throws and writes nothing', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->create();
    $before = $order->fresh()->status_history;

    expect(fn () => $order->transitionTo('completed', $tailor))->toThrow(InvalidOrderTransition::class);

    $fresh = $order->fresh();
    expect($fresh->status)->toBe('pending')->and($fresh->status_history)->toEqual($before);
});

test('a stale transition from a second tab throws and adds no entry', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->create();
    $second = Order::query()->findOrFail($order->id);

    $order->transitionTo('accepted', $tailor);

    expect(fn () => $second->transitionTo('accepted', $tailor))->toThrow(StaleOrderTransition::class);

    expect(collect($order->fresh()->status_history)->where('to', 'accepted'))->toHaveCount(1);
});

test('accepting twice over http gives one entry and one notification', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->create();

    $this->actingAs($tailor)->post(route('incoming.accept', $order))->assertRedirect();
    $this->actingAs($tailor)->post(route('incoming.accept', $order))->assertRedirect()->assertInertiaFlash('toast.type', 'error');

    expect(collect($order->fresh()->status_history)->where('to', 'accepted'))->toHaveCount(1)
        ->and(AppNotification::query()->where('order_id', (string) $order->id)->where('title', 'Order accepted')->count())->toBe(1);
});

test('rejecting keeps the reason in its own field and leaves the notes alone', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->create(['notes' => 'Please use navy.']);

    $this->actingAs($tailor)
        ->post(route('incoming.reject', $order), ['reason' => 'Out of fabric', 'notes' => 'Back in January'])
        ->assertRedirect();

    $fresh = $order->fresh();

    expect($fresh->status)->toBe('rejected')
        ->and($fresh->rejection_reason)->toBe('Out of fabric — Back in January')
        ->and($fresh->notes)->toBe('Please use navy.')
        ->and(historyOf($fresh)[1])->toBe(['from' => 'pending', 'to' => 'rejected', 'role' => 'tailor', 'note' => 'Out of fabric — Back in January']);
});

test('the customer reads the tailor\'s own words when no listed reason fits', function () {
    $order = Order::factory()->create();

    $this->actingAs(User::factory()->tailor()->create())
        ->post(route('incoming.reject', $order), ['reason' => 'Other', 'notes' => 'Please send a sharper logo']);

    expect($order->fresh()->rejection_reason)->toBe('Please send a sharper logo');
});

test('resubmitting a rejected order is recorded and a pending edit is not', function () {
    $customer = User::factory()->create();
    $product = Product::factory()->create();
    $tailor = User::factory()->tailor()->create();

    $this->actingAs($customer)->post(route('orders.store'), pricingPayload([pricedItem($product, ['M' => 1])]));
    $order = Order::query()->firstOrFail();

    $this->actingAs($customer)->put(route('orders.update', $order), pricingPayload([pricedItem($product, ['M' => 2])]));
    expect($order->fresh()->status_history)->toHaveCount(1);

    $order->transitionTo('rejected', $tailor, 'No stock', ['rejection_reason' => 'No stock']);
    $this->actingAs($customer)->put(route('orders.update', $order), pricingPayload([pricedItem($product, ['M' => 3])]));

    $fresh = $order->fresh();
    expect($fresh->status)->toBe('pending')
        ->and(collect($fresh->status_history)->pluck('to')->all())->toBe(['pending', 'rejected', 'pending'])
        ->and($fresh->rejection_reason)->toBeNull();
});

test('a submitted deposit leaves the order alone until the tailor verifies it', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    $this->actingAs($customer)->post(route('orders.payments.store', $order), ['kind' => 'deposit', 'method' => 'cash'])->assertRedirect();

    expect($order->fresh()->status)->toBe('accepted')
        ->and(count($order->fresh()->status_history))->toBe(count($order->status_history));

    $this->actingAs($tailor)->post(route('payments.verify', Payment::query()->firstOrFail()))->assertRedirect();

    $fresh = $order->fresh();

    expect($fresh->status)->toBe('deposit_paid')
        ->and(collect($fresh->status_history)->last()['by_role'])->toBe('tailor');
});

test('the tracking page lists the history for the customer', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->create();
    $order->transitionTo('accepted', $tailor);

    $this->actingAs($customer)
        ->get(route('order-tracking', $order))
        ->assertInertia(fn ($page) => $page
            ->where('order.history.0.to', 'pending')
            ->where('order.history.1.to', 'accepted')
            ->where('order.history.1.by_role', 'tailor')
            ->where('order.rejectionReason', null)
            ->has('order.history.1.at'));
});

test('the migration gives every existing order one history entry', function () {
    $mongo = DB::connection('mongodb');
    $mongo->table('orders')->insert([
        ['number' => 'TE-8001', 'status' => 'ready', 'customer_id' => 'c1', 'created_at' => now()->subDays(3), 'updated_at' => now()->subDay()],
        ['number' => 'TE-8002', 'status' => 'pending', 'customer_id' => 'c2', 'created_at' => now()->subDays(2), 'updated_at' => now()->subDays(2),
            'status_history' => [['from' => null, 'to' => 'pending', 'at' => now(), 'by_user_id' => 'c2', 'by_role' => 'customer', 'note' => null]]],
    ]);

    $migration = require database_path('migrations/2026_12_05_000003_backfill_status_history.php');
    $migration->up();
    $migration->up();

    $first = Order::query()->where('number', 'TE-8001')->firstOrFail();
    $second = Order::query()->where('number', 'TE-8002')->firstOrFail();

    expect($first->status_history)->toHaveCount(1)
        ->and($first->status_history[0]['to'])->toBe('ready')
        ->and($first->status_history[0]['from'])->toBeNull()
        ->and($first->status_history[0]['by_role'])->toBe('system')
        ->and($second->status_history)->toHaveCount(1);
});
