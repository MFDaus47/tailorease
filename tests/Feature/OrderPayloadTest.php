<?php

use App\Models\Design;
use App\Models\Order;
use App\Models\User;
use Illuminate\Http\UploadedFile;

test('a client supplied design file path is never stored', function () {
    $customer = User::factory()->create();

    $this->actingAs($customer)
        ->post(route('orders.store'), stringyOrderPayload(numbersProduct()) + [
            'design_file_path' => 'https://evil.test/x.png',
            'has_design' => '1',
        ])
        ->assertRedirect(route('my-orders'));

    $order = Order::query()->firstOrFail();

    expect($order->design_file_path)->toBeNull()
        ->and($order->has_design)->toBeFalse();
});

test('a client supplied design file path cannot replace the one on an existing order', function () {
    $customer = User::factory()->create();
    $product = numbersProduct();

    $this->actingAs($customer)->post(route('orders.store'), stringyOrderPayload($product));
    $order = Order::query()->firstOrFail();
    $order->forceFill(['design_file_path' => '/storage/designs/real.png', 'has_design' => true])->save();

    $this->actingAs($customer)
        ->put(route('orders.update', $order), stringyOrderPayload($product) + ['design_file_path' => 'https://evil.test/x.png'])
        ->assertRedirect();

    $order->refresh();

    expect($order->design_file_path)->toBe('/storage/designs/real.png')
        ->and($order->has_design)->toBeTrue();
});

test('order items keep only the known keys', function () {
    $customer = User::factory()->create();
    $payload = stringyOrderPayload(numbersProduct());
    $payload['items'][0]['foo'] = 'bar';
    $payload['items'][0]['design_file_path'] = 'https://evil.test/x.png';

    $this->actingAs($customer)
        ->post(route('orders.store'), $payload)
        ->assertRedirect(route('my-orders'));

    $item = (array) Order::query()->firstOrFail()->items[0];

    expect(array_keys($item))->toEqualCanonicalizing([
        'product_id', 'product_name', 'sizes', 'total_quantity', 'deposit_rate', 'base_price_sen', 'size_prices', 'subtotal_sen',
    ]);
});

test('an order cannot point at another customers design', function () {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $design = Design::query()->create(['user_id' => (string) $owner->id, 'name' => 'Mine']);

    $this->actingAs($other)
        ->post(route('orders.store'), stringyOrderPayload(numbersProduct()) + ['design_id' => (string) $design->id])
        ->assertForbidden();

    expect(Order::query()->count())->toBe(0);
});

test('an uploaded preview does not let an order claim another customers design', function () {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $design = Design::query()->create(['user_id' => (string) $owner->id, 'name' => 'Mine']);

    $this->actingAs($other)
        ->post(route('orders.store'), stringyOrderPayload(numbersProduct()) + [
            'design_id' => (string) $design->id,
            'design_file' => UploadedFile::fake()->createWithContent('preview.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')),
        ])
        ->assertForbidden();

    expect(Order::query()->count())->toBe(0);
});
