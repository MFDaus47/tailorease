<?php

use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use App\Support\OrderFormatter;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;

/** A ready order, with its balance verified or not. */
function readyOrder(string $fulfilment = 'pickup', bool $paid = false): Order
{
    $order = Order::factory()->qualityCheck()->create([
        'fulfilment' => $fulfilment,
        'delivery_address' => $fulfilment === 'delivery' ? '1 Jalan Test' : null,
    ]);
    $order->transitionTo('ready');

    if ($paid) {
        Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => $order->total_sen, 'status' => Payment::VERIFIED]);
    }

    return $order->fresh();
}

function parcelPhoto(): UploadedFile
{
    // A one-pixel PNG: the test image has no GD to draw one.
    return UploadedFile::fake()->createWithContent('parcel.png', (string) base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='));
}

beforeEach(function () {
    $this->tailor = User::factory()->tailor()->create();
});

test('a pickup order gets a six digit code when ready, and loses it when completed', function () {
    $order = readyOrder(paid: true);

    expect($order->pickup_code)->toMatch('/^\d{6}$/');

    $this->actingAs($order->customer)->get(route('order-tracking', $order))
        ->assertInertia(fn ($page) => $page->where('pickupCode', $order->pickup_code));
    $this->actingAs($this->tailor)->get(route('order-tracking', $order))
        ->assertInertia(fn ($page) => $page->where('pickupCode', null));

    $order->transitionTo('completed', $this->tailor);

    expect($order->pickup_code)->toBeNull();
});

test('a delivery order gets no pickup code', function () {
    expect(readyOrder('delivery')->pickup_code)->toBeNull();
});

test('the tailor opens an order by its code, and a wrong code says so', function () {
    $order = readyOrder();

    $this->actingAs($this->tailor)->post(route('collect'), ['code' => $order->pickup_code])
        ->assertRedirect(route('order-tracking', $order));
    expect($order->fresh()->status)->toBe('ready');

    $wrong = $order->pickup_code === '000000' ? '000001' : '000000';
    $this->actingAs($this->tailor)->post(route('collect'), ['code' => $wrong])->assertSessionHasErrors('code');
});

test('sending an unpaid parcel needs a reason', function () {
    $order = readyOrder('delivery');
    $payload = ['tracking_number' => 'spx my 0123456789', 'photos' => [parcelPhoto()]];

    $this->actingAs($this->tailor)->post(route('orders.dispatch', $order), $payload)->assertSessionHasErrors('unpaid_reason');
    expect($order->fresh()->dispatched_at)->toBeNull();

    $this->actingAs($this->tailor)->post(route('orders.dispatch', $order), [...$payload, 'unpaid_reason' => 'Club treasurer pays Friday'])
        ->assertSessionHasNoErrors();

    expect($order->fresh())
        ->tracking_number->toBe('SPXMY0123456789')
        ->dispatch_unpaid_reason->toBe('Club treasurer pays Friday')
        ->status->toBe('ready');
});

test('a sent parcel needs a photo, keeps it private, and replaces it on correction', function () {
    $order = readyOrder('delivery', paid: true);

    $this->actingAs($this->tailor)->post(route('orders.dispatch', $order), ['tracking_number' => 'ABC123456'])
        ->assertSessionHasErrors('photos');
    $this->actingAs($this->tailor)->post(route('orders.dispatch', $order), [
        'tracking_number' => 'ABC123456',
        'photos' => [UploadedFile::fake()->createWithContent('parcel.jpg', 'not a picture')],
    ])->assertSessionHasErrors('photos.0');

    $this->actingAs($this->tailor)->post(route('orders.dispatch', $order), ['tracking_number' => 'ABC123456', 'photos' => [parcelPhoto()]])
        ->assertSessionHasNoErrors();
    $first = $order->fresh()->dispatch_photos[0]['path'];

    $this->actingAs($order->customer)->get(route('orders.files', [$order, 'dispatch.0']))->assertOk();
    $this->actingAs(User::factory()->create())->get(route('orders.files', [$order, 'dispatch.0']))->assertNotFound();

    // The number alone can be corrected, and the photo stays.
    $this->actingAs($this->tailor)->post(route('orders.dispatch', $order), ['tracking_number' => 'ABC999999'])->assertSessionHasNoErrors();
    expect($order->fresh()->dispatch_photos[0]['path'])->toBe($first);

    $this->actingAs($this->tailor)->post(route('orders.dispatch', $order), ['tracking_number' => 'ABC999999', 'photos' => [parcelPhoto()]]);
    Storage::disk('local')->assertMissing($first);
});

test('the customer completes a sent, paid order by saying it arrived', function () {
    $order = readyOrder('delivery', paid: true);

    $this->actingAs($order->customer)->post(route('orders.received', $order));
    expect($order->fresh()->status)->toBe('ready');

    $order->update(['dispatched_at' => now(), 'tracking_number' => 'ABC123456']);
    $this->actingAs($order->customer)->post(route('orders.received', $order));

    expect($order->fresh()->status)->toBe('completed');
});

test('an unpaid parcel cannot be completed by the customer', function () {
    $order = readyOrder('delivery');
    $order->update(['dispatched_at' => now(), 'tracking_number' => 'ABC123456']);

    $this->actingAs($order->customer)->post(route('orders.received', $order));

    expect($order->fresh()->status)->toBe('ready');
});

test('the tailor shows a QR for the exact balance, and it verifies once CHIP says paid', function () {
    config(['payment.chip.brand_id' => 'brand', 'payment.chip.secret_key' => 'key', 'payment.chip.base_url' => 'https://chip.test/api/v1/']);
    $order = readyOrder();
    $state = 'created';
    Http::fake(function ($request) use (&$state, $order) {
        return $request->method() === 'POST'
            ? Http::response(['id' => 'purchase-1', 'checkout_url' => 'https://chip.test/p/purchase-1'])
            : Http::response(['id' => 'purchase-1', 'status' => $state, 'purchase' => ['products' => [['price' => $order->total_sen, 'quantity' => 1]]]]);
    });

    $this->actingAs($this->tailor)->post(route('payments.qr', $order));
    $this->actingAs($this->tailor)->post(route('payments.qr', $order));

    expect(Payment::query()->where('order_id', (string) $order->id)->count())->toBe(1);
    $this->actingAs($this->tailor)->get(route('order-tracking', $order))
        ->assertInertia(fn ($page) => $page->where('paymentQr.kind', 'balance')->where('viewer.canShowPaymentQr', true));
    Http::assertSent(fn ($request) => $request->method() !== 'POST' || $request['success_redirect'] === route('pay.done'));

    $state = 'paid';
    $this->actingAs($this->tailor)->post(route('payments.qr-check', $order));

    expect(Payment::query()->where('order_id', (string) $order->id)->value('status'))->toBe(Payment::VERIFIED);
});

test('cancelling the QR frees the order for another way to pay', function () {
    config(['payment.chip.brand_id' => 'brand', 'payment.chip.secret_key' => 'key', 'payment.chip.base_url' => 'https://chip.test/api/v1/']);
    $order = readyOrder();
    Http::fake(fn () => Http::response(['id' => 'purchase-1', 'checkout_url' => 'https://chip.test/p/purchase-1', 'status' => 'created']));

    $this->actingAs($this->tailor)->post(route('payments.qr', $order));
    $this->actingAs($this->tailor)->post(route('payments.qr-cancel', $order));

    Http::assertSent(fn ($request) => str_ends_with($request->url(), 'purchases/purchase-1/cancel/'));
    expect(Payment::query()->where('order_id', (string) $order->id)->value('status'))->toBe(Payment::REJECTED);

    $this->actingAs($this->tailor)->post(route('payments.record', $order), ['kind' => 'balance']);
    expect(Payment::query()->where('order_id', (string) $order->id)->where('status', Payment::VERIFIED)->count())->toBe(1);
});

test('a replaced parcel photo gets a new address, so nobody sees the old one from their browser cache', function () {
    $order = readyOrder('delivery', paid: true);
    $send = fn () => $this->actingAs($this->tailor)->post(route('orders.dispatch', $order), ['tracking_number' => 'ABC123456', 'photos' => [parcelPhoto()]]);
    $address = fn () => OrderFormatter::forCustomer($order->fresh())['dispatchPhotos'][0];

    $send();
    $first = $address();
    $send();

    expect($address())->not->toBe($first);
    $this->actingAs($order->customer)->get($address())->assertOk();
});

test('cancelling an order also closes its unpaid online payment at CHIP', function () {
    config(['payment.chip.brand_id' => 'brand', 'payment.chip.secret_key' => 'key', 'payment.chip.base_url' => 'https://chip.test/api/v1/']);
    $order = readyOrder();
    Http::fake(fn () => Http::response(['id' => 'purchase-1', 'checkout_url' => 'https://chip.test/p/purchase-1', 'status' => 'created']));

    $this->actingAs($this->tailor)->post(route('payments.qr', $order));
    $this->actingAs($this->tailor)->post(route('orders.cancel', $order), ['reason' => 'Out of cloth']);

    expect($order->fresh()->status)->toBe('cancelled');
    Http::assertSent(fn ($request) => str_ends_with($request->url(), 'purchases/purchase-1/cancel/'));
});

test('the tailor\'s day lists paid parcels that still have to be sent, and nothing else', function () {
    readyOrder('delivery');
    $paid = readyOrder('delivery', paid: true);
    readyOrder('delivery', paid: true)->update(['dispatched_at' => now(), 'tracking_number' => 'ABC123456']);
    readyOrder('pickup', paid: true);

    $this->actingAs($this->tailor)->get(route('tailor.dashboard'))
        ->assertInertia(fn ($page) => $page->has('parcels', 1)->where('parcels.0.id', (string) $paid->id));
});
