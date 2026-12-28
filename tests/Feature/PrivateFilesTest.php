<?php

use App\Models\Design;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Support\StoredFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** An order made through the form with a picture, a print layout and a panel. */
function orderWithFiles($test, User $customer): Order
{
    $product = Product::factory()->create();

    $test->actingAs($customer)->post(route('orders.store'), [
        ...pricingPayload([pricedItem($product, ['M' => 1])]),
        'design_file' => pngFile('front.png'),
        'design_print' => svgFile('print.svg'),
        'design_panels' => ['front' => svgFile('front.svg')],
    ])->assertSessionHasNoErrors();

    return Order::query()->latest('_id')->firstOrFail();
}

test('design files go to the private disk and are stored as plain disk paths', function () {
    $order = orderWithFiles($this, User::factory()->create());

    expect($order->design_file_path)->toMatch('#^designs/[0-9a-f-]{36}\.png$#')
        ->and($order->design_print_path)->toMatch('#^designs/[0-9a-f-]{36}\.svg$#')
        ->and($order->design_panels[0]['path'])->toMatch('#^designs/[0-9a-f-]{36}\.svg$#');

    Storage::disk('local')->assertExists($order->design_file_path);
    Storage::disk('local')->assertExists($order->design_print_path);
    expect(Storage::disk('public')->allFiles())->toBe([]);
});

test('the owner and a tailor can open an order file, with safe headers', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = orderWithFiles($this, $customer);

    foreach ([$customer, $tailor] as $user) {
        $this->actingAs($user)->get(route('orders.files', [$order, 'preview']))
            ->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('Content-Security-Policy', 'sandbox')
            ->assertHeader('Content-Type', 'image/png');
    }
});

test('svg and shop files are sent as downloads, pictures inline', function () {
    $customer = User::factory()->create();
    $order = orderWithFiles($this, $customer);

    $disposition = fn (string $key) => $this->actingAs($customer)->get(route('orders.files', [$order, $key]))
        ->assertOk()
        ->headers->get('Content-Disposition');

    expect($disposition('print'))->toStartWith('attachment')
        ->and($disposition('panel.front'))->toStartWith('attachment')
        ->and($disposition('preview'))->toStartWith('inline');
});

test('another customer is refused and a guest is sent to log in', function () {
    $order = orderWithFiles($this, User::factory()->create());

    $this->actingAs(User::factory()->create())->get(route('orders.files', [$order, 'preview']))->assertNotFound();

    auth()->logout();
    $this->get(route('orders.files', [$order, 'preview']))->assertRedirect();
});

test('a missing file or an odd key is a 404', function () {
    $customer = User::factory()->create();
    $order = orderWithFiles($this, $customer);

    $this->actingAs($customer)->get(route('orders.files', [$order, 'vector']))->assertNotFound();
    $this->actingAs($customer)->get(route('orders.files', [$order, 'panel.sleeve_left']))->assertNotFound();
    $this->actingAs($customer)->get('/orders/'.$order->id.'/files/..%2F..%2F.env')->assertNotFound();
    $this->actingAs($customer)->get('/orders/'.$order->id.'/files/design_edit')->assertNotFound();
});

test('the order pages hand out file routes, never disk paths', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = orderWithFiles($this, $customer);
    $base = '/orders/'.$order->id.'/files/';

    $this->actingAs($customer)->get(route('order-tracking', $order))->assertInertia(fn ($page) => $page
        ->where('order.designPreview', StoredFile::versioned($base.'preview', $order->design_file_path))
        ->where('order.designPrint', $base.'print')
        ->where('order.designLayout', $base.'print')
        ->where('order.designPanels.0.path', $base.'panel.front')
        ->where('order.designFront', null));

    $this->actingAs($tailor)->get(route('all-orders'))->assertInertia(fn ($page) => $page
        ->where('orders.0.designPreview', StoredFile::versioned($base.'preview', $order->design_file_path)));

    $this->actingAs($customer)->get(route('orders.edit', $order))->assertInertia(fn ($page) => $page
        ->where('orderToEdit.design_file_path', $base.'preview')
        ->where('orderToEdit.design_print_path', $base.'print')
        ->where('orderToEdit.design_panels.0.path', $base.'panel.front'));
});

test('a path saved before the move still works as it was', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->create();
    $order->forceFill(['design_file_path' => '/storage/designs/old.png', 'has_design' => true])->save();

    $this->actingAs($customer)->get(route('order-tracking', $order))
        ->assertInertia(fn ($page) => $page->where('order.designPreview', '/storage/designs/old.png'));
});

test('a saved design keeps its files private and opens only for its owner or a tailor', function () {
    $owner = User::factory()->create();
    $tailor = User::factory()->tailor()->create();

    $this->actingAs($owner)->post(route('designs.store'), [
        'name' => 'Tee', 'product_type' => 'tee', 'shirt_color' => '#ffffff',
        'elements' => [['type' => 'text']],
        'preview' => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
        'print_svg' => '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>',
    ])->assertSessionHasNoErrors();

    $design = Design::query()->firstOrFail();

    expect($design->preview_path)->toMatch('#^designs/[0-9a-f-]{36}\.png$#')
        ->and($design->print_path)->toMatch('#^designs/[0-9a-f-]{36}\.svg$#');
    Storage::disk('local')->assertExists($design->preview_path);
    expect(Storage::disk('public')->allFiles())->toBe([]);

    $this->actingAs($owner)->get(route('designs.files', [$design, 'preview']))->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
    $this->actingAs($tailor)->get(route('designs.files', [$design, 'print']))->assertOk();
    $this->actingAs(User::factory()->create())->get(route('designs.files', [$design, 'preview']))->assertNotFound();

    $this->actingAs($owner)->get(route('designerPage', ['design' => (string) $design->id]))
        ->assertInertia(fn ($page) => $page->where('design.preview', '/designs/'.$design->id.'/files/preview?v='.substr(md5($design->preview_path), 0, 10)));
});

test('editing a design gives its picture a new address so the old one is not shown from cache', function () {
    $owner = User::factory()->create();
    $save = fn (array $extra = []) => $this->actingAs($owner)->post(route('designs.store'), $extra + [
        'name' => 'Tee', 'product_type' => 'tee', 'shirt_color' => '#ffffff',
        'elements' => [['type' => 'text']],
        'preview' => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    ])->assertSessionHasNoErrors();
    $address = function () use ($owner): string {
        $seen = '';
        $this->actingAs($owner)->get(route('designerPage', ['design' => (string) Design::query()->firstOrFail()->id]))
            ->assertInertia(function ($page) use (&$seen) {
                $seen = $page->toArray()['props']['design']['preview'];
            });

        return $seen;
    };

    $save();
    $first = $address();

    $save(['id' => (string) Design::query()->firstOrFail()->id]);

    expect(Design::query()->count())->toBe(1)
        ->and($address())->not->toBe($first);
});

test('a vector preview is private to the person who asked for it', function () {
    $customer = User::factory()->create();
    $other = User::factory()->create();
    $svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="blue"/></svg>';

    $response = $this->actingAs($customer)->withHeaders(['Accept' => 'application/json'])
        ->post(route('designs.rasterize'), ['file' => upload('shirt.svg', $svg)]);

    $response->assertOk();
    $url = $response->json('raster');

    expect($url)->toStartWith('/designs/previews/')
        ->and($response->json('rasters.0'))->toStartWith('/designs/previews/');

    $this->actingAs($customer)->get($url)->assertOk()->assertHeader('Content-Type', 'image/png');
    $this->actingAs($other)->get($url)->assertNotFound();
})->skip(fn () => ! toolExists('rsvg-convert'), 'rsvg-convert is not installed');

test('the migration moves earlier files to the private disk and rewrites their paths', function () {
    $mongo = DB::connection('mongodb');
    Storage::disk('public')->put('designs/a.png', 'picture');
    Storage::disk('public')->put('designs/b.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
    Storage::disk('public')->put('designs/c.jpg', 'atlas');

    $mongo->table('orders')->insert([
        'number' => 'TE-9100',
        'design_file_path' => '/storage/designs/a.png',
        'design_print_path' => '/storage/designs/b.svg',
        'design_front_path' => null,
        'design_panels' => [['id' => 'front', 'label' => 'Front', 'path' => '/storage/designs/b.svg']],
        'design_vector_raster_path' => 'http://localhost:8000/storage/designs/a.png',
    ]);
    $mongo->table('designs')->insert(['name' => 'Old', 'preview_path' => 'http://localhost:8000/storage/designs/c.jpg', 'print_path' => '/storage/designs/b.svg']);

    $migration = require database_path('migrations/2026_12_05_000007_move_design_files_private.php');
    $migration->up();
    $migration->up(); // safe to run again

    $order = rawRow('orders');
    $design = rawRow('designs');

    expect($order['design_file_path'])->toBe('designs/a.png')
        ->and($order['design_print_path'])->toBe('designs/b.svg')
        ->and($order['design_panels'][0]['path'])->toBe('designs/b.svg')
        ->and($order['design_vector_raster_path'])->toBe('designs/a.png')
        ->and($design['preview_path'])->toBe('designs/c.jpg')
        ->and($design['print_path'])->toBe('designs/b.svg');

    Storage::disk('local')->assertExists('designs/a.png');
    Storage::disk('local')->assertExists('designs/c.jpg');
    Storage::disk('public')->assertMissing('designs/a.png');
    expect(Storage::disk('local')->get('designs/a.png'))->toBe('picture');
});
