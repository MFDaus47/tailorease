<?php

use App\Models\Design;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Support\AiExport;
use App\Support\ImportedArtwork;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Process\Process;

/** Runs a command line tool, and fails the test when the tool fails. */
function runTool(array $command): string
{
    return (new Process($command))->mustRun()->getOutput();
}

/**
 * The customer's own file: one page per colour, 100 x 200 mm, with a blue block in the top left quarter.
 * The word is there to check that lettering prints without the font.
 */
function customerPdf(string ...$colours): string
{
    $dir = sys_get_temp_dir().'/customer-'.uniqid();
    mkdir($dir);

    foreach ($colours as $i => $colour) {
        file_put_contents("$dir/$i.svg", '<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="200mm" viewBox="0 0 100 200">'
            .'<rect width="100" height="200" fill="'.$colour.'"/><rect width="50" height="100" fill="#0000ff"/>'
            .'<text x="55" y="190" font-size="8">ORIGINAL</text></svg>');
    }

    runTool(['rsvg-convert', '-f', 'pdf', '-o', "$dir/file.pdf", ...array_map(fn ($i) => "$dir/$i.svg", array_keys($colours))]);

    return "$dir/file.pdf";
}

/** One 100 x 200 mm piece at 10, 10 mm on a 120 x 220 mm layout. */
function pieceLayout(string $art): string
{
    return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="120mm" height="220mm" viewBox="0 0 120 220">'
        .'<svg x="10" y="4" width="100" height="206" viewBox="0 0 100 206" overflow="visible"><g transform="translate(0 6)">'
        .'<g id="front-print"><rect width="100" height="200" fill="#ffffff"/>'.$art.'</g></g></svg></svg>';
}

/** The light picture the designer shows, all grey, so any grey left in the result is preview quality. */
function previewPicture(string $attributes = '', string $original = '0 0 0 1 1 0', string $clip = '0,0 1,0 1,1 0,1'): string
{
    $chunk = fn (string $type, string $data) => pack('N', strlen($data)).$type.$data.pack('N', crc32($type.$data));
    $png = base64_encode("\x89PNG\r\n\x1a\n".$chunk('IHDR', pack('NNCCCCC', 8, 16, 8, 2, 0, 0, 0))
        .$chunk('IDAT', (string) gzcompress(str_repeat("\0".str_repeat("\x80\x80\x80", 8), 16))).$chunk('IEND', ''));

    return '<image xlink:href="data:image/png;base64,'.$png.'" x="0" y="0" width="100" height="200" preserveAspectRatio="none"'
        .' data-original="'.$original.'" data-original-clip="'.$clip.'" '.$attributes.' />';
}

/** The colour at each point of the finished file, given in millimetres on the piece. */
function coloursAt(string $bytes, array $points): array
{
    $base = tempnam(sys_get_temp_dir(), 'colour');
    file_put_contents($base, $bytes);
    // 25.4 DPI, so one pixel is one millimetre.
    runTool(['pdftocairo', '-png', '-r', '25.4', '-singlefile', $base, $base]);
    $image = imagecreatefrompng($base.'.png');
    // Any order details sit above the layout.
    $header = imagesy($image) - 220;

    return array_map(function (array $point) use ($image, $header) {
        $rgb = imagecolorsforindex($image, imagecolorat($image, $point[0] + 10, $point[1] + 10 + $header));

        return match (true) {
            $rgb['red'] > 200 && $rgb['green'] > 200 && $rgb['blue'] > 200 => 'white',
            $rgb['red'] > 200 && $rgb['green'] < 60 => 'red',
            $rgb['blue'] > 200 && $rgb['red'] < 60 => 'blue',
            $rgb['green'] > 100 && $rgb['red'] < 60 && $rgb['blue'] < 60 => 'green',
            abs($rgb['red'] - 128) < 12 && abs($rgb['green'] - 128) < 12 => 'grey',
            default => implode(',', $rgb),
        };
    }, $points);
}

it('prints the customer\'s own page instead of its picture, still as vectors and without its fonts', function () {
    $bytes = (new AiExport)->build(pieceLayout(previewPicture()), [], customerPdf('#ff0000'));

    expect(coloursAt($bytes, [[25, 50], [75, 50], [25, 150], [75, 150]]))->toBe(['blue', 'red', 'red', 'red'])
        ->and($bytes)->not->toContain('/FontFile');
});

it('keeps what the customer added on top of the imported page above it', function () {
    $svg = pieceLayout('<rect x="0" y="0" width="100" height="40" fill="#008000"/>'.previewPicture().'<rect x="10" y="60" width="30" height="20" fill="#008000"/>');

    // The first block was under the picture, so it stays hidden. The second one was over it.
    expect(coloursAt((new AiExport)->build($svg, [], customerPdf('#ff0000')), [[75, 20], [25, 70], [25, 90]]))
        ->toBe(['red', 'green', 'blue']);
});

it('cuts the page to its piece and leaves the picture around it', function () {
    $picture = previewPicture(clip: '0.6,0.1 0.9,0.1 0.9,0.9 0.6,0.9');

    expect(coloursAt((new AiExport)->build(pieceLayout($picture), [], customerPdf('#ff0000')), [[75, 100], [30, 100], [75, 10]]))
        ->toBe(['red', 'grey', 'grey']);
});

it('puts part of a page over the whole piece', function () {
    // The page is twice the piece in both directions, so only its blue quarter is on it.
    $picture = previewPicture(original: '0 0 0 2 2 0');

    expect(coloursAt((new AiExport)->build(pieceLayout($picture), [], customerPdf('#ff0000')), [[10, 10], [90, 190]]))->toBe(['blue', 'blue']);
});

it('mirrors, turns and flips the page the way the picture was', function (string $picture, array $blue, array $red) {
    expect(coloursAt((new AiExport)->build(pieceLayout($picture), [], customerPdf('#ff0000')), [$blue, $red]))->toBe(['blue', 'red']);
})->with([
    'mirrored sleeve' => [fn () => previewPicture(original: '0 0 0 1 1 1'), [75, 50], [25, 50]],
    'half a turn' => [fn () => previewPicture('transform="rotate(180 50 100)"'), [75, 150], [25, 50]],
    'flipped in the designer' => [fn () => previewPicture('transform="translate(50 100) scale(-1 1) translate(-50 -100)"'), [75, 50], [25, 50]],
]);

it('uses the page each picture came from', function () {
    $svg = pieceLayout(previewPicture(clip: '0,0 1,0 1,0.5 0,0.5').previewPicture(original: '1 0 0 1 1 0', clip: '0,0.5 1,0.5 1,1 0,1'));

    // The second picture covers the first one's page completely, and brings only its own half.
    expect(coloursAt((new AiExport)->build($svg, [], customerPdf('#ff0000', '#008000')), [[75, 50], [75, 150]]))->toBe(['grey', 'green']);
});

it('reads an SVG upload the same way', function () {
    $svg = dirname(customerPdf('#ff0000')).'/0.svg';

    expect(coloursAt((new AiExport)->build(pieceLayout(previewPicture()), [], $svg), [[25, 50], [75, 150]]))->toBe(['blue', 'red']);
});

/** A 100 x 200 mm file with one blue block and nothing drawn around it. */
function blockOnBarePage(): string
{
    $file = sys_get_temp_dir().'/block-'.uniqid().'.svg';
    file_put_contents($file, '<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="200mm" viewBox="0 0 100 200">'
        .'<rect width="50" height="100" fill="#0000ff"/></svg>');

    return $file;
}

it('prints bare paper as clean white, not as the picture underneath', function () {
    $pdf = blockOnBarePage().'.pdf';
    runTool(['rsvg-convert', '-f', 'pdf', '-o', $pdf, substr($pdf, 0, -4)]);
    $picture = previewPicture(clip: '0,0 1,0 1,0.9 0,0.9');

    // Below the clip is bleed, which only the picture has.
    expect(coloursAt((new AiExport)->build(pieceLayout($picture), [], $pdf), [[25, 50], [75, 50], [75, 195]]))
        ->toBe(['blue', 'white', 'grey']);
});

it('drops the picture of a see-through logo, so the cloth shows around it with no blurry rim', function () {
    $cloth = '<rect width="100" height="200" fill="#008000"/>';
    $bytes = (new AiExport)->build(pieceLayout($cloth.previewPicture()), [], blockOnBarePage());

    expect(coloursAt($bytes, [[25, 50], [75, 50]]))->toBe(['blue', 'green'])
        ->and($bytes)->not->toContain('/Subtype /Image');
});

it('prints a see-through logo that is the only thing on its layer', function () {
    $svg = str_replace('<rect width="100" height="200" fill="#ffffff"/>', '', pieceLayout(previewPicture()));

    expect(coloursAt((new AiExport)->build($svg, [], blockOnBarePage()), [[25, 50], [75, 50]]))->toBe(['blue', 'white']);
});

it('tells the shop when the artwork is only the preview picture', function (Closure $build) {
    $bytes = $build();
    $file = tempnam(sys_get_temp_dir(), 'note');
    file_put_contents($file, $bytes);

    expect(runTool(['pdftotext', $file, '-']))->toContain('Preview quality')
        ->and(coloursAt($bytes, [[25, 50]]))->not->toBe(['blue']);
})->with([
    'no original kept' => fn () => (new AiExport)->build(pieceLayout(previewPicture()), ['TE-1']),
    'an original that cannot be read' => function () {
        $broken = tempnam(sys_get_temp_dir(), 'broken');
        file_put_contents($broken, "%PDF-1.4\n1 0 obj << /Broken\n");

        return (new AiExport)->build(pieceLayout(previewPicture()), ['TE-1'], $broken);
    },
    'a page the original does not have' => fn () => (new AiExport)->build(pieceLayout(previewPicture(original: '3 0 0 1 1 0')), ['TE-1'], customerPdf('#ff0000')),
    'a see-through picture' => fn () => (new AiExport)->build(pieceLayout(previewPicture('opacity="0.5"')), ['TE-1'], customerPdf('#ff0000')),
]);

it('leaves a layout with no imported artwork in one drawing', function () {
    $svg = pieceLayout('<rect width="10" height="10" fill="#008000"/>');

    expect(ImportedArtwork::split($svg))->toBe(['passes' => [['svg' => $svg, 'pages' => []]], 'unplaced' => 0]);
});

it('keeps the picture when its numbers make no sense', function (string $original, string $clip) {
    expect(ImportedArtwork::split(pieceLayout(previewPicture(original: $original, clip: $clip)))['unplaced'])->toBe(1);
})->with([
    'words' => ['front', '0,0 1,0 1,1'],
    'no size' => ['0 0 0 0 1 0', '0,0 1,0 1,1'],
    'a page that is never drawn' => ['8 0 0 1 1 0', '0,0 1,0 1,1'],
    'no shape' => ['0 0 0 1 1 0', '0,0 1,0'],
]);

/** A saved design whose front is page 1 of an imported file. */
function importedDesign(array $overrides = []): array
{
    return array_merge([
        'name' => 'Crew', 'product_type' => 'polo', 'shirt_color' => '#ffffff', 'preview' => accessPreview(), 'preview_layout' => 'sheet',
        'elements' => [[
            'id' => 'upload-front', 'type' => 'image', 'name' => 'Uploaded front', 'units' => 'mm', 'panel' => 'front', 'src' => accessPreview(),
            'x' => 0, 'y' => 0, 'width' => 100, 'height' => 200, 'rotation' => 0, 'opacity' => 1, 'locked' => true, 'visible' => true, 'scaleX' => 1, 'scaleY' => 1,
            'origin' => ['page' => 0, 'place' => [0, 0, 1, 1], 'mirror' => false, 'clip' => [[0, 0], [1, 0], [1, 1], [0, 1]]],
        ]],
        'print_svg' => pieceLayout(previewPicture()),
    ], $overrides);
}

/** Uploads a file the way the order form does and returns the name the server kept it under. */
function uploadOriginal($test, User $customer): string
{
    return $test->actingAs($customer)->withHeaders(['Accept' => 'application/json'])
        ->post(route('designs.rasterize'), ['file' => upload('crew.ai', (string) file_get_contents(customerPdf('#ff0000')))])
        ->assertOk()->json('original');
}

it('prints an order from the customer\'s own file when its design was started from one', function () {
    $customer = User::factory()->create();
    $name = uploadOriginal($this, $customer);

    $this->actingAs($customer)->post(route('designs.store'), importedDesign(['original' => $name]))->assertSessionHasNoErrors();
    $design = Design::query()->firstOrFail();

    expect($name)->toEndWith('.ai')
        ->and($design->original_path)->toBe('designs/originals/'.$customer->id.'/'.$name)
        ->and($design->elements[0]['origin']['page'])->toBe(0);

    $this->actingAs($customer)
        ->post(route('orders.store'), pricingPayload([pricedItem(Product::factory()->create(), ['M' => 2])], ['design_id' => (string) $design->id]))
        ->assertSessionHasNoErrors();
    $order = Order::query()->firstOrFail();
    expect($order->design_vector_path)->toBe($design->original_path);

    $order->update(['status' => 'accepted']);
    $bytes = (string) $this->actingAs(User::factory()->tailor()->create())->get(route('orders.ai', $order))->assertOk()->getContent();

    expect(coloursAt($bytes, [[25, 50], [75, 150]]))->toBe(['blue', 'red']);
});

it('keeps the file through a later save, and lets it go when the imported art is removed', function () {
    $customer = User::factory()->create();
    $name = uploadOriginal($this, $customer);
    $save = fn (array $overrides) => $this->actingAs($customer)->post(route('designs.store'), importedDesign($overrides))->assertSessionHasNoErrors();

    $save(['original' => $name]);
    $id = (string) Design::query()->firstOrFail()->id;
    $save(['id' => $id]);
    expect(Design::query()->firstOrFail()->original_path)->toEndWith($name);

    $save(['id' => $id, 'elements' => accessElements()]);
    expect(Design::query()->firstOrFail()->original_path)->toBeNull();
});

it('takes the file from the customer\'s own order when that order is edited', function () {
    $customer = User::factory()->create();
    Storage::disk('local')->put('designs/on-order.ai', (string) file_get_contents(customerPdf('#ff0000')));
    $order = Order::factory()->create(['customer_id' => (string) $customer->id, 'design_vector_path' => 'designs/on-order.ai']);

    $this->actingAs($customer)->post(route('designs.store'), importedDesign(['original' => 'order', 'order_id' => (string) $order->id]))->assertSessionHasNoErrors();

    expect(Design::query()->firstOrFail()->original_path)->toBe('designs/on-order.ai');
});

it('does not use a file that belongs to someone else, and then promises no sharp print', function () {
    $name = uploadOriginal($this, User::factory()->create());

    $this->actingAs(User::factory()->create())->post(route('designs.store'), importedDesign(['original' => $name]))->assertSessionHasNoErrors();
    $design = Design::query()->firstOrFail();

    expect($design->original_path)->toBeNull()
        ->and($design->elements[0])->not->toHaveKey('origin');
});

it('refuses a file name that is a path', function () {
    $this->actingAs(User::factory()->create())->post(route('designs.store'), importedDesign(['original' => '../other/file.ai']))
        ->assertSessionHasErrors('original');
});

it('keeps a used file when old uploads are cleared, and removes one nobody used', function () {
    $customer = User::factory()->create();
    $used = 'designs/originals/'.$customer->id.'/used.ai';
    $unused = 'designs/originals/'.$customer->id.'/unused.ai';

    foreach ([$used, $unused] as $path) {
        Storage::disk('local')->put($path, 'x');
        touch(Storage::disk('local')->path($path), time() - 90 * 3600);
    }

    Design::query()->create(['user_id' => (string) $customer->id, 'name' => 'x', 'product_type' => 'polo', 'shirt_color' => '#fff', 'original_path' => $used]);
    $this->artisan('files:prune')->assertSuccessful();

    Storage::disk('local')->assertExists($used);
    Storage::disk('local')->assertMissing($unused);
});
