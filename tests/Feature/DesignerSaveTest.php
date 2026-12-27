<?php

use App\Models\Design;
use App\Models\Order;
use App\Models\User;
use App\Support\OrphanedFiles;
use Illuminate\Support\Facades\Storage;

// A 1x1 PNG, enough for the preview the designer posts.
const TINY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

function designPayload(array $overrides = []): array
{
    return array_merge([
        'name' => 'Studio',
        'product_type' => 'tshirt',
        'shirt_color' => '#1a1a2e',
        'elements' => [[
            'id' => 'el_1', 'type' => 'text', 'name' => 'Text', 'units' => 'mm', 'panel' => 'sleeve_left',
            'x' => 120, 'y' => 90, 'width' => 200, 'height' => 30, 'rotation' => 12, 'opacity' => 1,
            'locked' => false, 'visible' => true, 'scaleX' => 1, 'scaleY' => 1,
            'text' => 'TAILOR', 'fontSize' => 24, 'fontFamily' => 'Bebas Neue', 'fontStyle' => 'normal',
            'fontWeight' => 'bold', 'textDecoration' => '', 'fill' => '#ffffff', 'align' => 'center', 'letterSpacing' => 2,
        ]],
        'preview' => TINY_PNG,
        'preview_layout' => 'sheet',
        'print_svg' => '<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="10mm"></svg>',
    ], $overrides);
}

beforeEach(function () {
    Storage::fake('public');
    Storage::fake('local');
});

it('stores the print atlas, its layout, and the millimetre elements', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->post(route('designs.store'), designPayload())
        ->assertRedirect();

    $design = Design::query()->where('user_id', (string) $user->id)->firstOrFail();

    expect($design->preview_layout)->toBe('sheet')
        ->and($design->preview_path)->not->toBeEmpty()
        ->and($design->print_path)->not->toBeEmpty()
        ->and($design->elements[0]['panel'])->toBe('sleeve_left')
        ->and($design->elements[0]['units'])->toBe('mm')
        ->and($design->elements[0]['rotation'])->toBe(12);
});

it('stores sleeve and collar colours and hands them back when it reopens', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->post(route('designs.store'), designPayload(['part_colors' => ['sleeves' => '#c0392b', 'collar' => '#111111']]))
        ->assertRedirect();

    $design = Design::query()->where('user_id', (string) $user->id)->firstOrFail();

    expect($design->part_colors)->toBe(['sleeves' => '#c0392b', 'collar' => '#111111']);

    $this->actingAs($user)
        ->get(route('designerPage', ['design' => (string) $design->id]))
        ->assertInertia(fn ($page) => $page->where('design.partColors.sleeves', '#c0392b'));
});

it('saves a design without part colours and reopens it with none', function () {
    $user = User::factory()->create();

    $this->actingAs($user)->post(route('designs.store'), designPayload())->assertRedirect();

    $design = Design::query()->where('user_id', (string) $user->id)->firstOrFail();

    expect($design->part_colors)->toBeNull();

    $this->actingAs($user)
        ->get(route('designerPage', ['design' => (string) $design->id]))
        ->assertInertia(fn ($page) => $page->where('design.partColors', []));
});

it('rejects a part colour that is not a hex colour or is not a part', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->post(route('designs.store'), designPayload(['part_colors' => ['sleeves' => 'red']]))
        ->assertSessionHasErrors('part_colors.sleeves');

    $this->actingAs($user)
        ->post(route('designs.store'), designPayload(['part_colors' => ['hood' => '#ffffff']]))
        ->assertSessionHasErrors('part_colors');
});

it('keeps an older full-picture preview unless the designer says it is a sheet', function () {
    $user = User::factory()->create();

    $this->actingAs($user)->post(route('designs.store'), designPayload(['preview_layout' => null]))->assertRedirect();

    expect(Design::query()->where('user_id', (string) $user->id)->firstOrFail()->preview_layout)->toBe('full');
});

it('rejects a preview layout it does not know', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->post(route('designs.store'), designPayload(['preview_layout' => 'cube']))
        ->assertSessionHasErrors('preview_layout');
});

it('reopens a saved design with its layout and pieces', function () {
    $user = User::factory()->create();
    $this->actingAs($user)->post(route('designs.store'), designPayload());
    $design = Design::query()->where('user_id', (string) $user->id)->firstOrFail();

    $this->actingAs($user)
        ->get(route('designerPage', ['design' => (string) $design->id]))
        ->assertInertia(fn ($page) => $page
            ->component('DesignerPage')
            ->where('design.previewLayout', 'sheet')
            ->where('design.elements.0.panel', 'sleeve_left'));
});

it('does not let another customer open or overwrite the design', function () {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $this->actingAs($owner)->post(route('designs.store'), designPayload());
    $design = Design::query()->where('user_id', (string) $owner->id)->firstOrFail();

    $this->actingAs($other)
        ->post(route('designs.store'), designPayload(['id' => (string) $design->id, 'name' => 'Hijacked']))
        ->assertNotFound();

    expect($design->fresh()->name)->toBe('Studio');
});

it('stores the print layout without indenting, so centred lettering stays centred', function () {
    $user = User::factory()->create();
    $layout = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="20mm" height="20mm">'
        .'<g id="front-print"><text text-anchor="middle" xml:space="preserve"><tspan x="10" y="10">98</tspan></text>'
        .'<image xlink:href="'.TINY_PNG.'" x="0" y="0" width="5" height="5"/></g></svg>';

    $this->actingAs($user)->post(route('designs.store'), designPayload(['print_svg' => $layout]))->assertRedirect();

    $path = Design::query()->where('user_id', (string) $user->id)->firstOrFail()->print_path;
    $stored = Storage::disk('local')->get($path);

    expect($stored)->toContain('<text text-anchor="middle" xml:space="preserve"><tspan x="10" y="10">98</tspan></text>')
        ->and($stored)->toContain('xlink:href="'.TINY_PNG.'"');
});

it('keeps a background as its recipe and stores its fades in the print layout', function () {
    $user = User::factory()->create();
    $background = [
        'id' => 'el_bg', 'type' => 'background', 'name' => 'Background', 'units' => 'mm',
        'x' => 0, 'y' => 0, 'width' => 0, 'height' => 0, 'rotation' => 0, 'opacity' => 1,
        'locked' => true, 'visible' => true, 'scaleX' => 1, 'scaleY' => 1,
        'pattern' => 'flames', 'colors' => ['#24409a', '#1f7fd0'], 'sleevePattern' => null, 'sleeveColors' => ['#c0392b', '#e1b12c'], 'colorMode' => 'mix', 'scale' => 1.25, 'angle' => -15,
        'strength' => 1, 'fade' => 'up', 'reach' => 0.8, 'worn' => 0.4, 'sides' => 'slashed', 'sideColor' => '#c0392b', 'trimColor' => '#ffffff',
        'seed' => 7, 'panels' => ['front', 'back'],
    ];
    $layout = '<svg xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm"><g id="front-print"><g>'
        .'<defs><linearGradient id="front-fade-0" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="20"><stop offset="0.000" stop-color="#0b1f4d"/><stop offset="1.000" stop-color="#24409a"/></linearGradient></defs>'
        .'<path d="M1 1L9 1 9 9Z" fill="url(#front-fade-0)"/></g></g></svg>';

    $this->actingAs($user)
        ->post(route('designs.store'), designPayload(['elements' => [$background], 'print_svg' => $layout]))
        ->assertRedirect();

    $design = Design::query()->where('user_id', (string) $user->id)->firstOrFail();

    expect($design->elements[0])->toEqual($background)
        ->and(Storage::disk('local')->get($design->print_path))
        ->toContain('<linearGradient id="front-fade-0" gradientUnits="userSpaceOnUse"')
        ->toContain('fill="url(#front-fade-0)"');
});

it('never keeps the old print layout when a save does not bring a new one', function () {
    $user = User::factory()->create();
    $this->actingAs($user)->post(route('designs.store'), designPayload())->assertRedirect();
    $design = Design::query()->where('user_id', (string) $user->id)->firstOrFail();
    expect($design->print_path)->not->toBeEmpty();

    $this->actingAs($user)
        ->post(route('designs.store'), designPayload(['id' => (string) $design->id, 'print_svg' => null]))
        ->assertRedirect();

    expect($design->fresh()->print_path)->toBeNull();
});

it('accepts a print layout that carries a large picture', function () {
    $user = User::factory()->create();
    $big = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="10mm" height="10mm"><image xlink:href="data:image/jpeg;base64,'.str_repeat('QUJD', 700000).'" width="5" height="5"/></svg>';

    $this->actingAs($user)->post(route('designs.store'), designPayload(['print_svg' => $big]))->assertRedirect();

    expect(Design::query()->where('user_id', (string) $user->id)->firstOrFail()->print_path)->not->toBeEmpty();
});

function designWithPicture(string $src): array
{
    $picture = [
        'id' => 'el_pic', 'type' => 'image', 'name' => 'Logo', 'units' => 'mm', 'panel' => 'front',
        'x' => 10, 'y' => 10, 'width' => 100, 'height' => 60, 'rotation' => 0, 'opacity' => 1,
        'locked' => false, 'visible' => true, 'scaleX' => 1, 'scaleY' => 1, 'src' => $src,
    ];

    return designPayload(['elements' => [designPayload()['elements'][0], $picture]]);
}

it('keeps a placed picture as a private file and leaves only its address in the design', function () {
    $user = User::factory()->create();

    $this->actingAs($user)->post(route('designs.store'), designWithPicture(TINY_PNG))->assertRedirect();

    $design = Design::query()->where('user_id', (string) $user->id)->firstOrFail();
    $src = $design->elements[1]['src'];

    expect($src)->toStartWith('/designs/images/')->and($src)->toEndWith('.png');
    Storage::disk('local')->assertExists('designs/images/'.$user->id.'/'.basename($src));

    $this->actingAs($user)->get($src)->assertOk();
    $this->actingAs(User::factory()->create())->get($src)->assertNotFound();
});

it('does not save the same picture again when it is already a file', function () {
    $user = User::factory()->create();
    $this->actingAs($user)->post(route('designs.store'), designWithPicture(TINY_PNG))->assertRedirect();
    $design = Design::query()->where('user_id', (string) $user->id)->firstOrFail();
    $address = $design->elements[1]['src'];

    $this->actingAs($user)
        ->post(route('designs.store'), designWithPicture($address) + ['id' => (string) $design->id])
        ->assertRedirect();

    expect($design->fresh()->elements[1]['src'])->toBe($address)
        ->and(Storage::disk('local')->allFiles('designs/images/'.$user->id))->toHaveCount(1);
});

it('refuses a picture that is not really a picture', function () {
    $user = User::factory()->create();
    $fake = 'data:image/png;base64,'.base64_encode('<?php echo 1;');

    $this->actingAs($user)->post(route('designs.store'), designWithPicture($fake))->assertSessionHasErrors('elements');
});

it('does not prune a picture a design still uses', function () {
    $user = User::factory()->create();
    $this->actingAs($user)->post(route('designs.store'), designWithPicture(TINY_PNG))->assertRedirect();
    $path = 'designs/images/'.$user->id.'/'.basename(Design::query()->where('user_id', (string) $user->id)->firstOrFail()->elements[1]['src']);
    Storage::disk('local')->put('designs/images/'.$user->id.'/00000000-0000-0000-0000-000000000000.png', 'x');

    $removed = OrphanedFiles::prune(0);

    expect($removed)->toContain('local:designs/images/'.$user->id.'/00000000-0000-0000-0000-000000000000.png')
        ->and($removed)->not->toContain('local:'.$path);
    Storage::disk('local')->assertExists($path);
});

it('gives the order page the shirt colour and picture kind of its design, for the 3D mockup', function () {
    $customer = User::factory()->create();
    $design = Design::factory()->create(['user_id' => (string) $customer->id, 'shirt_color' => '#27ae60', 'preview_layout' => 'sheet']);
    $order = Order::factory()->forCustomer($customer)->create(['design_id' => (string) $design->id, 'has_design' => true]);

    $this->actingAs($customer)
        ->get(route('order-tracking', $order))
        ->assertInertia(fn ($page) => $page->where('order.designColor', '#27ae60')->where('order.designSheet', true)->where('order.designPatternedSleeves', false));
});

it('tells the order page when a pattern runs over the sleeves, so the 3D arms are covered all round', function (array $panels, bool $expected) {
    $customer = User::factory()->create();
    $design = Design::factory()->create([
        'user_id' => (string) $customer->id,
        'preview_layout' => 'sheet',
        'elements' => [['id' => 'el_bg', 'type' => 'background', 'panels' => $panels]],
    ]);
    $order = Order::factory()->forCustomer($customer)->create(['design_id' => (string) $design->id, 'has_design' => true]);

    $this->actingAs($customer)
        ->get(route('order-tracking', $order))
        ->assertInertia(fn ($page) => $page->where('order.designPatternedSleeves', $expected));
})->with([
    'sleeves on' => [['front', 'sleeve_left', 'sleeve_right'], true],
    'body only' => [['front', 'back'], false],
]);

it('leaves out a text box that was emptied, and opens a design that was saved with one', function () {
    $user = User::factory()->create();
    $text = designPayload()['elements'][0];

    $this->actingAs($user)
        ->post(route('designs.store'), designPayload(['elements' => [$text, [...$text, 'id' => 'el_2', 'text' => '']]]))
        ->assertRedirect();

    $design = Design::query()->where('user_id', (string) $user->id)->firstOrFail();

    expect($design->elements)->toHaveCount(1);

    $design->update(['elements' => [[...$text, 'text' => null], $text]]);

    $this->actingAs($user)
        ->get(route('designerPage', ['design' => (string) $design->id]))
        ->assertInertia(fn ($page) => $page->has('design.elements', 1)->where('design.elements.0.text', 'TAILOR'));
});

it('refuses a design with nothing but emptied text boxes', function () {
    $user = User::factory()->create();
    $text = designPayload()['elements'][0];

    $this->actingAs($user)
        ->post(route('designs.store'), designPayload(['elements' => [[...$text, 'text' => '  ']]]))
        ->assertSessionHasErrors('elements');

    expect(Design::query()->where('user_id', (string) $user->id)->exists())->toBeFalse();
});
