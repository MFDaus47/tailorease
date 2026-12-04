<?php

use App\Models\Design;
use App\Models\User;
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
        ->assertForbidden();

    expect($design->fresh()->name)->toBe('Studio');
});
