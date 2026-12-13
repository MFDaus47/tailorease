<?php

use App\Http\Middleware\HandleInertiaRequests;
use App\Models\Order;
use App\Models\User;

/*
 * The order page polls with a partial reload. Shared props left out of a partial reload keep
 * their old value on the client, so a flash message must be re-sent on every one (null once it
 * is gone); otherwise the toast for "Message sent." replays every few seconds.
 */
test('the flash message is re-read on a partial reload, so the page cannot replay a stale toast', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->create();

    $this->actingAs($customer)
        ->withSession(['success' => 'Message sent.'])
        ->get(route('order-tracking', $order), [
            'X-Inertia' => 'true',
            'X-Inertia-Version' => (string) app(HandleInertiaRequests::class)->version(request()),
            'X-Inertia-Partial-Component' => 'OrderTracking',
            'X-Inertia-Partial-Data' => 'messages',
        ])
        ->assertJsonPath('props.successMessage', 'Message sent.');
});
