<?php

use App\Models\Design;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Support\StoredFile;

test('the home page lists the products on sale and nothing that is off sale', function () {
    $onSale = Product::factory()->create(['name' => 'Home Polo', 'model_path' => '/models/polo.glb']);
    Product::factory()->unavailable()->create(['name' => 'Hidden Blazer']);

    $this->get(route('home'))->assertOk()->assertInertia(fn ($page) => $page
        ->component('welcome')
        ->has('products', 1)
        ->where('products.0.id', (string) $onSale->id)
        ->where('products.0.modelPath', '/models/polo.glb'));
});

test('each order on the customer pages carries the model of its product', function () {
    $customer = User::factory()->create();
    $polo = Product::factory()->create(['model_path' => '/models/polo.glb']);
    $plain = Product::factory()->create(['model_path' => null]);
    $withModel = Order::factory()->accepted()->create(['customer_id' => (string) $customer->id, 'product_id' => (string) $polo->id]);
    $withoutModel = Order::factory()->pending()->create(['customer_id' => (string) $customer->id, 'product_id' => (string) $plain->id]);

    $modelOf = fn ($orders, Order $order) => collect($orders)->firstWhere('id', (string) $order->id)['modelPath'];

    $this->actingAs($customer)->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->component('CustomerDashboard')
        ->has('products', 2)
        ->where('orders', fn ($orders) => $modelOf($orders, $withModel) === '/models/polo.glb' && $modelOf($orders, $withoutModel) === null));

    $this->actingAs($customer)->get(route('my-orders'))->assertInertia(fn ($page) => $page
        ->where('orders', fn ($orders) => $modelOf($orders, $withModel) === '/models/polo.glb'));

    $this->actingAs($customer)->get(route('order-tracking', $withModel))->assertInertia(fn ($page) => $page
        ->where('order.modelPath', '/models/polo.glb')
        ->where('order.productId', (string) $polo->id));
});

test('each order on the customer pages carries its design picture', function () {
    $customer = User::factory()->create();
    $design = Design::factory()->create([
        'user_id' => (string) $customer->id,
        'preview_layout' => 'sheet',
        'preview_path' => 'designs/preview.jpg',
        'shirt_color' => '#c0392b',
    ]);
    $withDesign = Order::factory()->accepted()->create([
        'customer_id' => (string) $customer->id,
        'has_design' => true,
        'design_id' => (string) $design->id,
        'design_file_path' => 'designs/preview.jpg',
    ]);
    $plain = Order::factory()->pending()->create(['customer_id' => (string) $customer->id]);

    $row = fn ($orders, Order $order) => collect($orders)->firstWhere('id', (string) $order->id);

    $this->actingAs($customer)->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('orders', fn ($orders) => $row($orders, $withDesign)['designPreview'] === StoredFile::versioned('/orders/'.$withDesign->id.'/files/preview', $withDesign->design_file_path)
            && $row($orders, $withDesign)['designSheet'] === true
            && $row($orders, $withDesign)['designColor'] === '#c0392b'
            && $row($orders, $plain)['designPreview'] === null
            && $row($orders, $plain)['designSheet'] === false));

    $this->actingAs($customer)->get(route('my-orders'))->assertInertia(fn ($page) => $page
        ->where('orders', fn ($orders) => $row($orders, $withDesign)['designPreview'] === StoredFile::versioned('/orders/'.$withDesign->id.'/files/preview', $withDesign->design_file_path)
            && $row($orders, $withDesign)['designSheet'] === true
            && $row($orders, $withDesign)['designColor'] === '#c0392b'));
});

test('the shipped catalog text describes the garments it names', function () {
    $seeder = file_get_contents(database_path('seeders/ProductSeeder.php'));

    expect($seeder)->not->toContain('evening gown')
        ->and($seeder)->not->toContain('suit jacket')
        ->and($seeder)->not->toContain('trousers')
        ->and($seeder)->not->toContain('kurta');
});
