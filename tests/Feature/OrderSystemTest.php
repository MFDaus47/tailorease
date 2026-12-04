<?php

use App\Models\AppNotification;
use App\Models\Design;
use App\Models\Order;
use App\Models\Product;
use App\Models\Sticker;
use App\Models\User;
use App\Support\Notifier;
use App\Support\VectorRasterizer;
use Illuminate\Http\UploadedFile;

function makeProduct(): Product
{
    return Product::create([
        'name' => 'Test Shirt',
        'description' => 'A shirt',
        'category' => 'Shirts',
        'image_path' => '/products-images/test.jpg',
        'base_price' => 40,
        'deposit_rate' => 0.5,
        'available' => true,
        'rating' => 4,
    ]);
}

function orderPayload(Product $product): array
{
    return [
        'product_id' => (string) $product->id,
        'product_name' => $product->name,
        'sizes' => ['M' => 2],
        'total_quantity' => 2,
        'total' => 80,
        'deposit' => 40,
        'remaining_balance' => 40,
        'due_date' => now()->addDays(14)->toDateString(),
        'notes' => 'Hem it',
        'has_design' => false,
        'items' => [[
            'product_id' => (string) $product->id,
            'product_name' => $product->name,
            'sizes' => ['M' => 2],
            'total_quantity' => 2,
            'base_price' => 40,
            'subtotal' => 80,
        ]],
    ];
}

test('catalog includes products saved with integer availability', function () {
    $customer = User::factory()->create();

    Product::query()->insert([
        'name' => 'Seeded Shirt',
        'description' => 'A shirt',
        'category' => 'Shirts',
        'image_path' => '/products-images/test.jpg',
        'base_price' => 40,
        'deposit_rate' => 0.5,
        'available' => 1,
        'rating' => 4,
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    $this->actingAs($customer)
        ->get(route('catalog'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('ApparelCatalog')
            ->has('products', 1)
            ->where('products.0.name', 'Seeded Shirt')
            ->where('products.0.available', true));
});

test('catalog and order pages use real routes', function () {
    $customer = User::factory()->create();
    $product = makeProduct();

    $this->actingAs($customer)
        ->get(route('catalog'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('ApparelCatalog')->has('products', 1));

    $this->actingAs($customer)
        ->get(route('order-form', ['product' => $product->id]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('OrderForm'));
});

test('a customer order can be accepted, paid, and moved forward one step', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->create(['role' => 'tailor']);
    $product = makeProduct();

    $this->actingAs($customer)
        ->post(route('orders.store'), orderPayload($product))
        ->assertRedirect(route('my-orders'));

    $order = Order::first();
    expect($order->status)->toBe('pending')
        ->and($order->number)->toMatch('/^TE-\d{4,}$/');

    $this->actingAs($customer)
        ->post(route('all-orders.update-status', $order), ['status' => 'accepted'])
        ->assertForbidden();

    $this->actingAs($tailor)
        ->get(route('order-tracking', $order))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('viewer.canDecide', true)
            ->where('viewer.canPayDeposit', false)
            ->where('viewer.canEdit', false)
            ->where('order.number', $order->number));

    $this->actingAs($tailor)
        ->post(route('incoming.accept', $order))
        ->assertRedirect();

    $this->actingAs($tailor)
        ->post(route('orders.payments.store', $order), ['kind' => 'deposit'])
        ->assertForbidden();

    $this->actingAs($tailor)
        ->post(route('all-orders.update-status', $order), ['status' => 'completed'])
        ->assertStatus(422);

    $this->actingAs($customer)
        ->get(route('order-tracking', $order))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('viewer.canPayDeposit', true)
            ->where('viewer.canDecide', false));

    $this->actingAs($customer)
        ->post(route('orders.payments.store', $order), ['kind' => 'deposit'])
        ->assertRedirect(route('orders.payment-success', $order));

    expect($order->fresh()->status)->toBe('deposit_paid');

    $this->actingAs($tailor)
        ->post(route('all-orders.update-status', $order), ['status' => 'in_production'])
        ->assertRedirect();

    $this->actingAs($customer)
        ->post(route('orders.messages.store', $order), ['body' => 'Please use navy thread.'])
        ->assertRedirect();

    $this->actingAs($tailor)
        ->get(route('kanban'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('KanbanBoard'));

    $this->actingAs($tailor)
        ->get(route('reports'))
        ->assertOk();
});

test('orders store a public number and optional title', function () {
    $customer = User::factory()->create();
    $product = makeProduct();

    $this->actingAs($customer)
        ->post(route('orders.store'), orderPayload($product) + ['order_name' => 'Friday jerseys'])
        ->assertRedirect(route('my-orders'));

    $first = Order::query()->first();
    expect($first->order_name)->toBe('Friday jerseys')
        ->and($first->number)->toMatch('/^TE-\d{4,}$/');

    $this->actingAs($customer)
        ->post(route('orders.store'), orderPayload($product))
        ->assertRedirect(route('my-orders'));

    $second = Order::query()->get()->first(fn (Order $order) => (string) $order->id !== (string) $first->id);
    expect((int) substr((string) $second->number, 3))->toBe(((int) substr((string) $first->number, 3)) + 1);

    $this->actingAs($customer)
        ->get(route('my-orders'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('orders', function ($orders) {
            $names = collect($orders)->pluck('name');

            return $names->contains('Friday jerseys') && $names->contains(null);
        }));
});

test('notifications stay with the role that should see them', function () {
    $user = User::factory()->create(['role' => 'customer']);

    Notifier::to((string) $user->id, 'order', 'Customer note', 'For the customer');
    Notifier::to((string) $user->id, 'order', 'Tailor note', 'For the tailor', null, 'tailor');

    $this->actingAs($user)
        ->get(route('notifications'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->has('notifications', 1)
            ->where('notifications.0.title', 'Customer note'));

    $this->actingAs($user)
        ->post(route('notifications.read-all'))
        ->assertRedirect();

    expect(AppNotification::query()->where('title', 'Customer note')->first()->read)->toBeTrue()
        ->and(AppNotification::query()->where('title', 'Tailor note')->first()->read)->toBeFalse();

    $user->update(['role' => 'tailor']);

    $this->actingAs($user->fresh())
        ->get(route('notifications'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->has('notifications', 1)
            ->where('notifications.0.title', 'Tailor note'));
});

test('a sheet upload stores the painted frame and the shop cut files', function () {
    $customer = User::factory()->create();
    $product = makeProduct();

    $this->actingAs($customer)
        ->post(route('orders.store'), orderPayload($product) + [
            'has_design' => true,
            'design_file' => UploadedFile::fake()->create('print-frame.png', 20, 'image/png'),
            'design_source' => UploadedFile::fake()->create('source.png', 30, 'image/png'),
            'design_print' => UploadedFile::fake()->create('print.svg', 2, 'image/svg+xml'),
            'design_front' => UploadedFile::fake()->create('front-piece.png', 20, 'image/png'),
            'design_back' => UploadedFile::fake()->create('back-piece.png', 20, 'image/png'),
            'design_model_path' => '/models/vneck_jersey.glb',
            'design_edit' => json_encode([
                'crop' => true,
                'front' => ['panX' => 12, 'panY' => -4, 'scale' => 1.2],
                'back' => ['panX' => 0, 'panY' => 3, 'scale' => 1],
                'pushes' => [['half' => 'front', 'x' => 0.2, 'y' => 0.3, 'dx' => 0.01, 'dy' => -0.02]],
            ]),
        ])
        ->assertRedirect(route('my-orders'));

    $order = Order::query()->first();

    expect($order->design_file_path)->toStartWith('/storage/designs/')
        ->and($order->design_source_path)->toStartWith('/storage/designs/')
        ->and($order->design_print_path)->toStartWith('/storage/designs/')
        ->and($order->design_front_path)->toStartWith('/storage/designs/')
        ->and($order->design_back_path)->toStartWith('/storage/designs/')
        ->and($order->design_model_path)->toBe('/models/vneck_jersey.glb')
        ->and($order->design_edit['front']['scale'])->toEqual(1.2)
        ->and($order->has_design)->toBeTrue();

    $this->actingAs($customer)
        ->put(route('orders.update', $order), orderPayload($product) + ['has_design' => true])
        ->assertRedirect(route('my-orders'));

    $order->refresh();

    expect($order->design_print_path)->toStartWith('/storage/designs/')
        ->and($order->design_edit['pushes'][0]['half'])->toBe('front');

    $this->actingAs($customer)
        ->put(route('orders.update', $order), orderPayload($product) + [
            'has_design' => false,
            'sheet_removed' => true,
        ])
        ->assertRedirect(route('my-orders'));

    $order->refresh();

    expect($order->design_print_path)->toBeNull()
        ->and($order->design_model_path)->toBeNull()
        ->and($order->design_file_path)->toBeNull()
        ->and($order->design_doc)->toBeNull()
        ->and($order->has_design)->toBeFalse();
});

test('a vector upload is stored as the authoritative print file', function () {
    $customer = User::factory()->create();
    $product = makeProduct();
    $svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#112233"/></svg>';
    $vector = UploadedFile::fake()->createWithContent('jersey.svg', $svg);

    $preview = $this->actingAs($customer)->post(route('designs.rasterize'), [
        'file' => $vector,
    ]);

    if (app(VectorRasterizer::class)->supports('svg')) {
        $preview->assertOk();
        expect($preview->json('pages'))->toBe(1)
            ->and($preview->json('raster'))->toStartWith('/storage/designs/');
    } else {
        $preview->assertStatus(422);
    }

    $this->actingAs($customer)
        ->post(route('orders.store'), orderPayload($product) + [
            'has_design' => true,
            'design_file' => UploadedFile::fake()->create('print-frame.png', 20, 'image/png'),
            'design_vector' => UploadedFile::fake()->createWithContent('jersey.svg', $svg),
            'design_print' => UploadedFile::fake()->create('layout.svg', 2, 'image/svg+xml'),
            'design_model_path' => '/models/vneck_jersey.glb',
            'design_doc' => json_encode([
                'version' => 1,
                'garment' => '/models/vneck_jersey.glb',
                'size' => 'M',
                'crop' => true,
                'panels' => [
                    'front' => ['panX' => 4, 'panY' => 0, 'scale' => 1.5],
                    'back' => ['panX' => 0, 'panY' => 0, 'scale' => 1],
                ],
                'pushes' => [['panel' => 'front', 'x' => 0.2, 'y' => 0.4, 'dx' => 0.01, 'dy' => 0]],
            ]),
            'design_panel_labels' => json_encode(['front' => 'Front', 'sleeve_left' => 'Left sleeve']),
            'design_panels' => [
                'front' => UploadedFile::fake()->create('front.svg', 2, 'image/svg+xml'),
                'sleeve_left' => UploadedFile::fake()->create('sleeve.svg', 2, 'image/svg+xml'),
            ],
        ])
        ->assertRedirect(route('my-orders'));

    $order = $customer->orders()->first();
    $panelIds = collect($order->design_panels)->map(function ($panel) {
        if ($panel instanceof Traversable) {
            $panel = iterator_to_array($panel);
        }

        return is_array($panel) ? ($panel['id'] ?? null) : null;
    })->all();

    expect($order->design_vector_path)->toStartWith('/storage/designs/')
        ->and($order->design_doc['version'])->toEqual(1)
        ->and($order->design_doc['panels']['front']['scale'])->toEqual(1.5)
        ->and($order->design_edit['front']['scale'])->toEqual(1.5)
        ->and($order->design_edit['pushes'][0]['half'])->toBe('front')
        ->and($order->design_layout_svg_path)->toStartWith('/storage/designs/')
        ->and($panelIds)->toContain('front')
        ->and($panelIds)->toContain('sleeve_left');

    if (app(VectorRasterizer::class)->supports('svg')) {
        expect($order->design_vector_raster_path)->toStartWith('/storage/designs/')
            ->and($order->design_vector_pages)->toBe(1);
    }
});

test('a studio design replaces an uploaded sheet and brings its own print layout', function () {
    $customer = User::factory()->create();
    $product = makeProduct();

    $this->actingAs($customer)
        ->post(route('orders.store'), orderPayload($product) + [
            'has_design' => true,
            'design_file' => UploadedFile::fake()->create('print-frame.png', 20, 'image/png'),
            'design_print' => UploadedFile::fake()->create('layout.svg', 2, 'image/svg+xml'),
            'design_front' => UploadedFile::fake()->create('front.png', 2, 'image/png'),
            'design_back' => UploadedFile::fake()->create('back.png', 2, 'image/png'),
            'design_model_path' => '/models/polo.glb',
        ])
        ->assertRedirect(route('my-orders'));

    $order = $customer->orders()->first();
    expect($order->design_front_path)->toStartWith('/storage/designs/');

    $design = Design::create([
        'user_id' => (string) $customer->id,
        'name' => 'Studio polo',
        'product_type' => 'polo',
        'shirt_color' => '#112233',
        'elements' => [],
        'production' => ['garment' => '/models/polo.glb'],
        'preview_path' => '/storage/designs/atlas.jpg',
        'preview_layout' => 'sheet',
        'print_path' => '/storage/designs/studio-layout.svg',
    ]);

    $this->actingAs($customer)
        ->put(route('orders.update', $order), orderPayload($product) + [
            'has_design' => true,
            'design_id' => (string) $design->id,
            'sheet_removed' => true,
        ])
        ->assertRedirect(route('my-orders'));

    $order->refresh();

    expect($order->design_id)->toBe((string) $design->id)
        ->and($order->design_file_path)->toBe('/storage/designs/atlas.jpg')
        ->and($order->design_print_path)->toBe('/storage/designs/studio-layout.svg')
        ->and($order->design_layout_svg_path)->toBe('/storage/designs/studio-layout.svg')
        ->and($order->design_model_path)->toBe('/models/polo.glb')
        ->and($order->design_front_path)->toBeNull()
        ->and($order->design_back_path)->toBeNull()
        ->and($order->has_design)->toBeTrue();
});

test('dropping a studio design from an order clears it', function () {
    $customer = User::factory()->create();
    $product = makeProduct();
    $design = Design::create([
        'user_id' => (string) $customer->id,
        'name' => 'Studio polo',
        'product_type' => 'polo',
        'shirt_color' => '#112233',
        'elements' => [],
        'preview_path' => '/storage/designs/atlas.jpg',
        'preview_layout' => 'sheet',
        'print_path' => '/storage/designs/studio-layout.svg',
    ]);

    $this->actingAs($customer)
        ->post(route('orders.store'), orderPayload($product) + ['has_design' => true, 'design_id' => (string) $design->id])
        ->assertRedirect(route('my-orders'));

    $order = $customer->orders()->first();
    expect($order->design_print_path)->toBe('/storage/designs/studio-layout.svg');

    $this->actingAs($customer)
        ->put(route('orders.update', $order), orderPayload($product) + ['sheet_removed' => true])
        ->assertRedirect(route('my-orders'));

    $order->refresh();

    expect($order->design_id)->toBeNull()
        ->and($order->design_file_path)->toBeNull()
        ->and($order->design_print_path)->toBeNull()
        ->and($order->has_design)->toBeFalse();
});

test('tailors can store an svg sticker and customers can open it in the designer', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->create(['role' => 'tailor']);

    $this->actingAs($tailor)
        ->post(route('stickers.store'), [
            'name' => 'Mark',
            'category' => 'Badges',
            'tags' => 'mark, badge',
            'svg' => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>',
            'active' => true,
        ])
        ->assertRedirect(route('manage-catalog'));

    expect(Sticker::where('slug', 'mark')->exists())->toBeTrue();

    $this->actingAs($customer)
        ->get(route('designerPage'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('DesignerPage')->has('stickers'));
});
