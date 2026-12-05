<?php

use App\Http\Middleware\HandleInertiaRequests;
use App\Models\Order;
use App\Models\User;
use Illuminate\Support\Facades\Route;

beforeEach(function () {
    Route::middleware('web')->group(function () {
        Route::get('/_t/{code}', fn (int $code) => abort($code, 'internal detail that must not show'));
        Route::get('/_t-boom', fn () => throw new RuntimeException('database password is hunter2'));
    });
});

test('another customer\'s order is a branded 404 page', function () {
    $order = Order::factory()->create();

    $this->actingAs(User::factory()->create())->get(route('order-tracking', $order))
        ->assertNotFound()
        ->assertInertia(fn ($p) => $p->component('error')->where('status', 404)->where('title', 'Page not found'));
});

test('each failure gets its own plain message', function (int $code, string $title) {
    config(['app.debug' => false]); // with debug on, a 5xx keeps the developer's page
    $this->actingAs(User::factory()->create())->get("/_t/{$code}")
        ->assertStatus($code)
        ->assertInertia(fn ($p) => $p->component('error')->where('status', $code)->where('title', $title)
            ->where('message', fn ($message) => ! str_contains((string) $message, 'internal detail')));
})->with([
    [403, 'You can\'t open this'],
    [404, 'Page not found'],
    [419, 'Session expired'],
    [429, 'Too many requests'],
    [503, 'Back soon'],
]);

test('a server error shows a safe page and never the exception', function () {
    config(['app.debug' => false]);

    $response = $this->actingAs(User::factory()->create())->get('/_t-boom');

    $response->assertStatus(500)->assertInertia(fn ($p) => $p->component('error')->where('status', 500)->where('title', 'Something went wrong'));
    expect($response->getContent())->not->toContain('hunter2');
});

test('a visit made by the app gets the error page as an Inertia response', function () {
    $this->actingAs(User::factory()->create())
        ->get('/_t/404', ['X-Inertia' => 'true', 'X-Requested-With' => 'XMLHttpRequest', 'X-Inertia-Version' => (string) app(HandleInertiaRequests::class)->version(request())])
        ->assertStatus(404)->assertHeader('X-Inertia', 'true');
});

test('requests that ask for JSON still get JSON', function () {
    $this->actingAs(User::factory()->create())->getJson('/_t/404')->assertNotFound()->assertJsonStructure(['message']);
});

test('a tailor moving an order somewhere it cannot go is told, not shown an error page', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->create(['status' => 'cancelled']);

    $this->actingAs($tailor)->from('/all-orders')->post(route('all-orders.update-status', $order), ['status' => 'accepted'])
        ->assertRedirect('/all-orders')->assertInertiaFlash('toast.type', 'error');
    expect($order->fresh()->status)->toBe('cancelled');
});

test('accepting or rejecting an order that was already decided is a message', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->accepted()->create();

    $this->actingAs($tailor)->from('/incoming')->post(route('incoming.accept', $order))->assertRedirect('/incoming')->assertInertiaFlash('toast.type', 'error');
    $this->actingAs($tailor)->from('/incoming')->post(route('incoming.reject', $order), ['reason' => 'No'])->assertRedirect('/incoming')->assertInertiaFlash('toast.type', 'error');
    expect($order->fresh()->status)->toBe('accepted');
});

test('editing an order that has moved on is a message', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    $this->actingAs($customer)->from('/my-orders')->put(route('orders.update', $order), stringyOrderPayload(numbersProduct()))
        ->assertRedirect('/my-orders')->assertInertiaFlash('toast.type', 'error');
});
