<?php

use App\Models\Order;
use App\Models\Product;
use App\Models\Sticker;
use App\Models\User;
use App\Support\OrderPricing;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

function productForm(array $over = []): array
{
    return $over + [
        'name' => 'Training Tee', 'category' => 'Shirts', 'base_price' => '30', 'deposit_rate' => '0.5',
        'available' => '1', 'description' => 'Plain tee',
        'sizes' => [['code' => 'M', 'surcharge' => '0', 'chest' => '']],
    ];
}

beforeEach(function () {
    $this->tailor = User::factory()->tailor()->create();
});

test('a product is archived, not deleted, and its old orders keep it', function () {
    $product = Product::factory()->create();
    $order = Order::factory()->forProduct($product)->create();

    $this->actingAs($this->tailor)->post(route('products.archive', $product))->assertRedirect();

    expect(Product::query()->find($product->id))->not->toBeNull()
        ->and($product->fresh()->archived_at)->not->toBeNull()
        ->and(Order::query()->find($order->id)->product_name)->toBe($product->name);
});

test('there is no way to delete a product', function () {
    expect(Route::has('products.destroy'))->toBeFalse();
});

test('an archived product is gone from the catalog and cannot be ordered', function () {
    $product = Product::factory()->create();
    $this->actingAs($this->tailor)->post(route('products.archive', $product));

    $this->actingAs(User::factory()->create())->get(route('catalog'))
        ->assertInertia(fn ($p) => $p->where('products', fn ($products) => collect($products)->pluck('id')->doesntContain((string) $product->id)));

    expect(fn () => OrderPricing::quote([['product_id' => (string) $product->id, 'sizes' => ['M' => 1]]]))->toThrow(ValidationException::class);
});

test('the tailor still sees an archived product, marked, and can restore it', function () {
    $product = Product::factory()->create();
    $this->actingAs($this->tailor)->post(route('products.archive', $product));

    $this->actingAs($this->tailor)->get(route('manage-catalog'))
        ->assertInertia(fn ($p) => $p->where('products', fn ($products) => collect($products)->firstWhere('id', (string) $product->id)['archived'] === true));

    $this->actingAs($this->tailor)->post(route('products.restore', $product))->assertRedirect();
    expect($product->fresh()->archived_at)->toBeNull();
    $this->actingAs(User::factory()->create())->get(route('catalog'))
        ->assertInertia(fn ($p) => $p->where('products', fn ($products) => collect($products)->pluck('id')->contains((string) $product->id)));
});

test('the catalog page the tailor manages leaves stickers to the designer', function () {
    $this->actingAs($this->tailor)->get(route('manage-catalog'))
        ->assertInertia(fn ($p) => $p->component('ManageCatalog')->has('products')->missing('stickers'));
});

test('image rule', function (UploadedFile $file, bool $ok) {
    $response = $this->actingAs($this->tailor)->post(route('products.store'), productForm(['image' => $file]));

    $ok ? $response->assertSessionHasNoErrors() : $response->assertSessionHasErrors('image');
})->with([
    'png' => [fn () => pngFile('a.png'), true],
    'webp' => [fn () => upload('a.webp', 'RIFF'.pack('V', 12).'WEBPVP8 '.str_repeat("\0", 40)), true],
    'gif' => [fn () => upload('a.gif', 'GIF89a'.str_repeat("\0", 40)), false],
    'svg' => [fn () => upload('a.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), false],
    'php in disguise' => [fn () => upload('a.png', '<?php echo 1;'), false],
    'too large' => [fn () => pngFile('big.png', 4200), false],
]);

test('a typed-in image address is ignored', function () {
    $this->actingAs($this->tailor)->post(route('products.store'), productForm(['image_path' => 'https://evil.example/x.png']))->assertSessionHasNoErrors();

    expect(Product::query()->where('name', 'Training Tee')->first()->image_path)->not->toContain('evil.example');
});

test('replacing the image deletes the old file, and editing without one keeps it', function () {
    $this->actingAs($this->tailor)->post(route('products.store'), productForm(['image' => pngFile('a.png')]));
    $product = Product::query()->where('name', 'Training Tee')->firstOrFail();
    $old = Str::after($product->image_path, '/storage/');
    Storage::disk('public')->assertExists($old);

    $this->actingAs($this->tailor)->put(route('products.update', $product), productForm(['name' => 'Renamed']))->assertSessionHasNoErrors();
    expect($product->fresh()->image_path)->toBe($product->image_path);
    Storage::disk('public')->assertExists($old);

    $this->actingAs($this->tailor)->put(route('products.update', $product), productForm(['image' => pngFile('b.png')]))->assertSessionHasNoErrors();
    Storage::disk('public')->assertMissing($old);
    Storage::disk('public')->assertExists(Str::after($product->fresh()->image_path, '/storage/'));
});

test('a bundled picture is never deleted from disk when it is replaced', function () {
    $product = Product::factory()->create(['image_path' => '/products-images/test.jpg']);

    $this->actingAs($this->tailor)->put(route('products.update', $product), productForm(['image' => pngFile('b.png')]))->assertSessionHasNoErrors();

    expect($product->fresh()->image_path)->toContain('/storage/products/');
});

test('the 3D model must be one of the bundled .glb files', function (string $path, bool $ok) {
    $response = $this->actingAs($this->tailor)->post(route('products.store'), productForm(['model_path' => $path]));

    $ok ? $response->assertSessionHasNoErrors() : $response->assertSessionHasErrors('model_path');
})->with([
    ['/models/polo.glb', true],
    ['https://evil.example/m.glb', false],
    ['/models/../.env', false],
    ['/models/x.exe', false],
]);

test('two stickers can share a name', function () {
    $sticker = fn (string $name) => ['name' => $name, 'category' => 'Badges', 'svg' => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0h1v1z"/></svg>', 'active' => '1'];

    foreach (['Star', 'Star', 'Star', '★', '★'] as $name) {
        $this->actingAs($this->tailor)->post(route('stickers.store'), $sticker($name))->assertRedirect(route('manage-catalog'));
    }

    expect(Sticker::query()->orderBy('_id')->pluck('slug')->all())->toBe(['star', 'star-2', 'star-3', 'sticker', 'sticker-2']);
});

test('a mistake in the product form is explained in the words of the form', function () {
    $this->actingAs($this->tailor)->post(route('products.store'), productForm([
        'deposit_rate' => '1.5',
        'sizes' => [['code' => 'M', 'surcharge' => '0', 'chest' => ''], ['code' => 'm', 'surcharge' => '900', 'chest' => ''], ['code' => '', 'surcharge' => '0', 'chest' => '']],
    ]))->assertSessionHasErrors([
        'deposit_rate' => 'The deposit rate must be between 1% and 100%.',
        'sizes.1.code' => 'Each size can be listed only once.',
        'sizes.1.surcharge' => 'A surcharge must be between RM 0 and RM 500.',
        'sizes.2.code' => 'Give every size a short code, such as M or 3XL.',
    ]);
});

test('a cut cannot be free or ask for no deposit, because its orders could never start', function (array $over, string $field) {
    $this->actingAs($this->tailor)->post(route('products.store'), productForm($over))->assertSessionHasErrors($field);

    expect(Product::query()->count())->toBe(0);
})->with([
    'no price' => [['base_price' => '0'], 'base_price'],
    'no deposit' => [['deposit_rate' => '0'], 'deposit_rate'],
]);
