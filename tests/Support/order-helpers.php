<?php

use App\Models\Product;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;

function numbersProduct(): Product
{
    return Product::create([
        'name' => 'Numbers Shirt',
        'description' => 'A shirt',
        'category' => 'Shirts',
        'image_path' => '/products-images/test.jpg',
        'base_price_sen' => 3500,
        'deposit_rate' => 0.5,
        'available' => true,
        'rating' => 4,
    ]);
}

/** What the order form really sends: multipart, so every scalar is a string. */
function stringyOrderPayload(Product $product): array
{
    return [
        'due_date' => now()->addDays(14)->toDateString(),
        'items' => [[
            'product_id' => (string) $product->id,
            'sizes' => ['XS' => '0', 'S' => '0', 'M' => '4', 'L' => '0', 'XL' => '0', 'XXL' => '0'],
        ]],
    ];
}

/**
 * The first document of a collection as MongoDB holds it, with no model casts in the way.
 * The query builder is used because it runs inside the test transaction. JSON keeps the
 * difference between 4, 4.0 and "4".
 */
function rawRow(string $table): array
{
    return json_decode(json_encode(DB::connection('mongodb')->table($table)->first(), JSON_PRESERVE_ZERO_FRACTION), true);
}

function rawOrder(): array
{
    return rawRow('orders');
}

/** A customer's post: only what they choose. Prices are the server's job. */
function pricingPayload(array $items, array $extra = []): array
{
    return [
        'due_date' => now()->addDays(14)->toDateString(),
        'items' => $items,
    ] + $extra;
}

function pricedItem(Product $product, array $sizes): array
{
    return ['product_id' => (string) $product->id, 'sizes' => $sizes];
}

/** A real file on disk, so validation sees the real bytes and the name the browser sent. */
function upload(string $name, string $bytes): UploadedFile
{
    $path = tempnam(sys_get_temp_dir(), 'up');
    file_put_contents($path, $bytes);

    return new UploadedFile($path, $name, null, null, true);
}

/** A 1x1 PNG. `$padKb` adds trailing bytes to reach a size without changing what the file is. */
function pngFile(string $name = 'art.png', int $padKb = 0): UploadedFile
{
    return upload($name, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==').str_repeat("\0", $padKb * 1024));
}

function svgFile(string $name = 'layout.svg'): UploadedFile
{
    return upload($name, '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="red"/></svg>');
}

/** A file that starts with `$header` and is `$kb` KB long, made sparse so it costs no memory. */
function bigFile(string $name, string $header, int $kb): UploadedFile
{
    $path = tempnam(sys_get_temp_dir(), 'big');
    $handle = fopen($path, 'wb');
    fwrite($handle, $header);
    ftruncate($handle, $kb * 1024);
    fclose($handle);

    return new UploadedFile($path, $name, null, null, true);
}

function accessElements(): array
{
    return [['id' => 'el_1', 'type' => 'text', 'name' => 'Text', 'units' => 'mm', 'panel' => 'sleeve_left', 'x' => 1, 'y' => 1, 'width' => 20, 'height' => 5, 'rotation' => 0, 'opacity' => 1, 'locked' => false, 'visible' => true, 'scaleX' => 1, 'scaleY' => 1, 'text' => 'HI', 'fontSize' => 12, 'fontFamily' => 'Bebas Neue', 'fontStyle' => 'normal', 'fontWeight' => 'bold', 'textDecoration' => '', 'fill' => '#ffffff', 'align' => 'center', 'letterSpacing' => 0]];
}

function accessPreview(): string
{
    return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
}

/** For tests that need a drawing tool from the Docker image. */
function toolExists(string $name): bool
{
    $process = new Process(['which', $name]);
    $process->run();

    return $process->isSuccessful();
}
