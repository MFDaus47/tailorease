<?php

use App\Models\Design;
use App\Models\Order;
use App\Models\Product;
use App\Models\Sticker;
use App\Models\User;
use App\Support\VectorRasterizer;
use Illuminate\Support\Facades\Storage;

const BAD_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" onload="alert(1)"><script>alert(2)</script><rect width="10" height="10" fill="red"/><foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject></svg>';

function expectClean(string $svg): void
{
    expect(strtolower($svg))->not->toContain('<script')
        ->and(strtolower($svg))->not->toContain('onload')
        ->and(strtolower($svg))->not->toContain('foreignobject')
        ->and($svg)->toContain('<rect');
}

beforeEach(function () {
    Storage::fake('public');
});

test('an uploaded print layout and panels are stored clean', function () {
    $customer = User::factory()->create();
    $product = Product::factory()->create();

    $this->actingAs($customer)->post(route('orders.store'), [
        ...pricingPayload([pricedItem($product, ['M' => 1])]),
        'design_file' => pngFile(),
        'design_print' => upload('print.svg', BAD_SVG),
        'design_panels' => ['front' => upload('front.svg', BAD_SVG)],
    ])->assertSessionHasNoErrors();

    $order = Order::query()->firstOrFail();

    expectClean(Storage::disk('public')->get(str_replace('/storage/', '', $order->design_print_path)));
    expectClean(Storage::disk('public')->get(str_replace('/storage/', '', $order->design_panels[0]['path'])));
});

test('an uploaded svg shop file is stored clean', function () {
    $customer = User::factory()->create();
    $product = Product::factory()->create();
    $this->mock(VectorRasterizer::class)->shouldReceive('rasterize')->andThrow(new RuntimeException('skip'));

    $this->actingAs($customer)->post(route('orders.store'), [
        ...pricingPayload([pricedItem($product, ['M' => 1])]),
        'design_file' => pngFile(),
        'design_vector' => upload('shirt.svg', BAD_SVG),
    ])->assertSessionHasNoErrors();

    expectClean(Storage::disk('public')->get(str_replace('/storage/', '', Order::query()->firstOrFail()->design_vector_path)));
});

test('a design saved in the designer stores a clean print layout', function () {
    $customer = User::factory()->create();

    $this->actingAs($customer)->post(route('designs.store'), [
        'name' => 'Tee', 'product_type' => 'tee', 'shirt_color' => '#ffffff',
        'elements' => [['type' => 'text']],
        'preview' => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
        'print_svg' => BAD_SVG,
    ])->assertSessionHasNoErrors();

    $path = Design::query()->firstOrFail()->print_path;

    expectClean(Storage::disk('public')->get(str_replace('/storage/', '', $path)));
});

test('a design whose layout is not an svg keeps no layout', function () {
    $customer = User::factory()->create();

    $this->actingAs($customer)->post(route('designs.store'), [
        'name' => 'Tee', 'product_type' => 'tee', 'shirt_color' => '#ffffff',
        'elements' => [['type' => 'text']],
        'preview' => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
        'print_svg' => '<html><body><svg></svg></body></html>',
    ])->assertSessionHasNoErrors();

    expect(Design::query()->firstOrFail()->print_path)->toBeNull();
});

test('a sticker is stored clean, and a sticker that is not an svg is refused', function () {
    $tailor = User::factory()->tailor()->create();
    $post = fn (string $svg) => $this->actingAs($tailor)->post(route('stickers.store'), [
        'name' => 'Star', 'category' => 'Shapes', 'svg' => $svg, 'active' => true,
    ]);

    $post(BAD_SVG)->assertSessionHasNoErrors();
    expectClean(Sticker::query()->firstOrFail()->svg);
    expect(Sticker::query()->firstOrFail()->svg)->toStartWith('<svg');

    $post('<html><body>no</body></html>')->assertSessionHasErrors('svg');
    expect(Sticker::query()->count())->toBe(1);
});

test('the migration cleans svgs that were stored before sanitising', function () {
    Sticker::query()->create(['name' => 'Old', 'slug' => 'old', 'category' => 'x', 'tags' => [], 'svg' => BAD_SVG, 'active' => true]);
    Storage::disk('public')->put('designs/old-layout.svg', BAD_SVG);
    Storage::disk('public')->put('designs/photo.png', 'not touched');

    $migration = require database_path('migrations/2026_12_05_000006_sanitize_stored_svgs.php');
    $migration->up();
    $migration->up(); // safe to run again

    expectClean(Sticker::query()->firstOrFail()->svg);
    expectClean(Storage::disk('public')->get('designs/old-layout.svg'));
    expect(Storage::disk('public')->get('designs/photo.png'))->toBe('not touched');
});
