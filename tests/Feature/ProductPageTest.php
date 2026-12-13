<?php

use App\Models\Product;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

test('a guest can open an available cut and sees the display fields, or null when they are empty', function () {
    $full = numbersProduct();
    $full->forceFill(['fabric' => 'Cotton', 'colours' => 'Navy, white', 'lead_time' => '2 weeks', 'minimum_order' => '12 pieces'])->save();
    $bare = Product::factory()->create(['available' => true]);

    $this->get(route('cuts.show', $full))->assertInertia(fn (Assert $page) => $page
        ->component('ProductDetail')
        ->where('product.fabric', 'Cotton')
        ->where('product.colours', 'Navy, white')
        ->where('product.leadTime', '2 weeks')
        ->where('product.minimumOrder', '12 pieces'));

    $this->get(route('cuts.show', $bare))->assertInertia(fn (Assert $page) => $page
        ->where('product.fabric', null)->where('product.leadTime', null)->where('product.minimumOrder', null));
});

test('an archived or unavailable cut is a 404', function () {
    $archived = Product::factory()->create(['available' => true, 'archived_at' => now()]);
    $off = Product::factory()->create(['available' => false]);

    $this->get(route('cuts.show', $archived))->assertNotFound();
    $this->get(route('cuts.show', $off))->assertNotFound();
});

test('the tailor saves the display fields from Manage catalog, and they never change the price', function () {
    $tailor = User::factory()->tailor()->create();
    $product = numbersProduct();
    $before = $product->base_price_sen;

    $this->actingAs($tailor)->put(route('products.update', $product), [
        'name' => $product->name,
        'category' => $product->category,
        'base_price' => $before / 100,
        'deposit_rate' => 0.5,
        'available' => true,
        'sizes' => [['code' => 'M', 'surcharge' => 0]],
        'fabric' => '  Polyester  ',
        'lead_time' => '',
    ])->assertSessionHasNoErrors();

    $product->refresh();
    expect($product->fabric)->toBe('Polyester')->and($product->lead_time)->toBeNull()->and($product->base_price_sen)->toBe($before);

    $this->actingAs($tailor)->put(route('products.update', $product), [
        'name' => $product->name, 'category' => $product->category, 'base_price' => 10, 'deposit_rate' => 0.5, 'available' => true,
        'sizes' => [['code' => 'M']], 'fabric' => str_repeat('x', 121),
    ])->assertSessionHasErrors('fabric');
});

test('the help pages are public, and an unknown one is a 404', function (string $page) {
    $this->get(route('help', $page))->assertOk()->assertInertia(fn ($p) => $p->component('Info')->where('page', $page));
})->with(['faq', 'terms', 'refunds', 'size-guide', 'visit']);

test('an unknown help page is a 404', function () {
    $this->get('/help/secrets')->assertNotFound();
});
