<?php

use App\Models\Message;
use App\Models\Order;
use App\Models\User;
use App\Support\Shop;
use Illuminate\Support\Carbon;

// 2026-12-31 16:30 UTC is 2027-01-01 00:30 in Kuala Lumpur.
beforeEach(fn () => Carbon::setTestNow('2026-12-31 16:30:00 UTC'));
afterEach(fn () => Carbon::setTestNow());

test('the shop day is the Malaysian day, not the UTC day', function () {
    expect(Shop::today()->toDateString())->toBe('2027-01-01')
        ->and(now()->toDateString())->toBe('2026-12-31')
        ->and(config('tailorease.display_timezone'))->toBe('Asia/Kuala_Lumpur');
});

test('a message sent at 00:30 Malaysia time shows 00:30', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->create();
    Message::create(['order_id' => (string) $order->id, 'user_id' => (string) $customer->id, 'body' => 'Hi', 'sender_role' => 'customer']);

    $this->actingAs($customer)->get(route('order-tracking', $order))
        ->assertInertia(fn ($page) => $page->where('messages.0.time', 'Jan 01, 12:30 AM'));
});

test('order dates are in Malaysian time', function () {
    $customer = User::factory()->create();
    Order::factory()->forCustomer($customer)->create();

    $this->actingAs($customer)->get(route('my-orders'))
        ->assertInertia(fn ($page) => $page->where('orders.0.createdAt', '2027-01-01')->where('orders.0.date', 'Jan 01, 2027'));
});

test('reports put the order in the Malaysian month', function () {
    Order::factory()->create();
    $tailor = User::factory()->tailor()->create();

    $this->actingAs($tailor)->get(route('reports'))->assertInertia(function ($page) {
        $months = collect($page->toArray()['props']['months']);

        return $page->where('months', fn ($m) => collect($m)->firstWhere('key', '2027-01')['orders'] === 1
            && collect($m)->firstWhere('key', '2026-12')['orders'] === 0);
    });
});

test('the export names the file and the order date by Malaysian day', function () {
    Order::factory()->create();
    $tailor = User::factory()->tailor()->create();

    $response = $this->actingAs($tailor)->get(route('all-orders.export'));

    expect($response->headers->get('Content-Disposition'))->toContain('all-orders-2027-01-01.csv')
        ->and($response->streamedContent())->toContain('2027-01-01');
});

test('a due date follows the lead time counted from the Malaysian day', function (string $date, bool $accepted) {
    $customer = User::factory()->create();
    $payload = stringyOrderPayload(numbersProduct());
    $payload['due_date'] = $date;

    $response = $this->actingAs($customer)->post(route('orders.store'), $payload);

    $accepted ? $response->assertSessionHasNoErrors() : $response->assertSessionHasErrors('due_date');
})->with([
    'two days out' => ['2027-01-03', false],
    'today by UTC plus five (one day short in Malaysia)' => ['2027-01-05', false],
    'exactly the minimum' => ['2027-01-06', true],
    'the maximum' => ['2027-06-30', true],
    'one day past the maximum' => ['2027-07-01', false],
    'yesterday' => ['2026-12-31', false],
]);

test('the pages are told the shop day and the lead times', function () {
    $this->actingAs(User::factory()->create())->get(route('catalog'))
        ->assertInertia(fn ($page) => $page->where('shop.today', '2027-01-01')
            ->where('shop.minLeadDays', 5)
            ->where('shop.maxLeadDays', 180)
            ->where('shop.timezone', 'Asia/Kuala_Lumpur'));
});
