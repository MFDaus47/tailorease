<?php

use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Support\VectorRasterizer;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const SAFE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="red"/></svg>';
const HTML_PAGE = '<!doctype html><html><body><script>fetch("/x")</script></body></html>';

function placeOrder($test, User $customer, array $files)
{
    $product = Product::factory()->create();

    return $test->actingAs($customer)->post(route('orders.store'), [
        ...pricingPayload([pricedItem($product, ['M' => 1])]),
        ...$files,
    ]);
}

beforeEach(function () {
    Storage::fake('public');
    Storage::fake('local');
});

test('an order refuses files that are not what their field expects', function (string $field, string $name, string $bytes) {
    placeOrder($this, User::factory()->create(), [$field => upload($name, $bytes)])
        ->assertSessionHasErrors($field);

    expect(Storage::disk('public')->allFiles())->toBe([])
        ->and(Storage::disk('local')->allFiles())->toBe([]);
})->with([
    'html as a preview' => ['design_file', 'art.png', HTML_PAGE],
    'html named html' => ['design_file', 'page.html', HTML_PAGE],
    'php as a preview' => ['design_file', 'shell.php', '<?php echo 1;'],
    'a program as a preview' => ['design_file', 'setup.exe', "MZ\x90\x00\x03\x00\x00"],
    'svg as a front piece' => ['design_front', 'front.png', SAFE_SVG],
    'html as the print layout' => ['design_print', 'print-layout.svg', HTML_PAGE],
    'png as the print layout' => ['design_print', 'print-layout.svg', "\x89PNG\r\n\x1a\n"],
    'html as the vector file' => ['design_vector', 'shirt.ai', HTML_PAGE],
    'html as a pdf' => ['design_vector', 'shirt.pdf', HTML_PAGE],
    'a png as the vector file' => ['design_vector', 'shirt.pdf', "\x89PNG\r\n\x1a\n"],
]);

test('html pretending to be a panel is refused', function () {
    placeOrder($this, User::factory()->create(), ['design_panels' => ['front' => upload('front.svg', HTML_PAGE)]])
        ->assertSessionHasErrors('design_panels.front');

    expect(Storage::disk('public')->allFiles())->toBe([])
        ->and(Storage::disk('local')->allFiles())->toBe([]);
});

test('real pictures and layouts are stored under a server-made name with the real extension', function () {
    $customer = User::factory()->create();

    placeOrder($this, $customer, [
        'design_file' => pngFile('../../evil name.php.png'),
        'design_print' => upload('print-layout.svg', SAFE_SVG),
        'design_front' => pngFile('front.png'),
    ])->assertSessionHasNoErrors()->assertRedirect(route('my-orders'));

    $order = Order::query()->firstOrFail();

    foreach (['design_file_path' => 'png', 'design_print_path' => 'svg', 'design_front_path' => 'png'] as $field => $extension) {
        expect($order->{$field})->toMatch('#^designs/[0-9a-f-]{36}\.'.$extension.'$#');
    }
});

test('a pdf or postscript vector file keeps an ai extension only when its content fits', function () {
    $customer = User::factory()->create();
    // The fake body is not a drawable PDF, and drawing it is not what this test is about.
    $this->mock(VectorRasterizer::class)->shouldReceive('rasterize')->andThrow(new RuntimeException('unreadable'));

    placeOrder($this, $customer, ['design_file' => pngFile(), 'design_vector' => upload('shirt.ai', "%PDF-1.5\n%fake body\n")])->assertSessionHasNoErrors();

    expect(Order::query()->firstOrFail()->design_vector_path)->toEndWith('.ai');
});

test('a file over its size limit is refused', function (string $field, string $name, string $header, int $kb) {
    placeOrder($this, User::factory()->create(), [$field => bigFile($name, $header, $kb)])
        ->assertSessionHasErrors($field);
})->with([
    'preview over 15 MB' => ['design_file', 'big.png', 'PNG

', 15 * 1024 + 8],
    'print layout over 5 MB' => ['design_print', 'big.svg', '<svg xmlns="http://www.w3.org/2000/svg">', 5 * 1024 + 8],
    'vector over 50 MB' => ['design_vector', 'big.pdf', '%PDF-1.4', 50 * 1024 + 8],
]);

test('the rasterize endpoint refuses what it cannot be given', function () {
    $customer = User::factory()->create();
    $post = fn (UploadedFile $file) => $this->actingAs($customer)
        ->withHeaders(['Accept' => 'application/json'])
        ->post(route('designs.rasterize'), ['file' => $file]);

    $post(upload('shirt.ai', HTML_PAGE))->assertStatus(422)->assertJsonValidationErrors('file');
    $post(bigFile('shirt.pdf', '%PDF-1.4', 51 * 1024))->assertStatus(422)->assertJsonValidationErrors('file');

    // The preview screen asks for ndjson to show progress. Its errors must still be readable JSON.
    $this->actingAs($customer)
        ->withHeaders(['Accept' => 'application/x-ndjson'])
        ->post(route('designs.rasterize'), ['file' => upload('shirt.ai', HTML_PAGE)])
        ->assertStatus(422)
        ->assertJsonPath('message', fn ($message) => str_contains($message, 'must be a'));
});

test('the designer refuses a preview that is too large or not a picture', function () {
    $customer = User::factory()->create();
    $base = ['name' => 'Tee', 'product_type' => 'tee', 'shirt_color' => '#ffffff', 'elements' => [['type' => 'text']]];

    $this->actingAs($customer)->post(route('designs.store'), [...$base, 'preview' => 'data:image/png;base64,'.base64_encode(str_repeat('A', 3 * 1024 * 1024 + 1024))])
        ->assertSessionHasErrors('preview');
    $this->actingAs($customer)->post(route('designs.store'), [...$base, 'preview' => 'data:image/png;base64,'.base64_encode(HTML_PAGE)])
        ->assertSessionHasErrors('preview');
    $this->actingAs($customer)->post(route('designs.store'), [...$base, 'preview' => 'data:image/png;base64,'.PNG_1X1, 'elements' => array_fill(0, 501, ['type' => 'text'])])
        ->assertSessionHasErrors('elements');

    $this->actingAs($customer)->post(route('designs.store'), [...$base, 'preview' => 'data:image/png;base64,'.PNG_1X1])
        ->assertSessionHasNoErrors();
});

test('php allows only what the app needs', function () {
    $ini = file_get_contents(base_path('docker/php/Dockerfile')).file_get_contents(base_path('docker-compose.yml'));

    expect($ini)->not->toContain('320M')
        ->and($ini)->toContain('upload_max_filesize=60M')
        ->and($ini)->toContain('post_max_size=100M')
        ->and($ini)->toContain('memory_limit=512M')
        ->and($ini)->toContain('max_execution_time=60');
});
