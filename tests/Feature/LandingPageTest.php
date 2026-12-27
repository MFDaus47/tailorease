<?php

test('the home page is Tailor-Ease, not the starter kit', function () {
    $this->get(route('home'))->assertOk()->assertInertia(fn ($p) => $p->component('welcome'));

    expect(file_get_contents(resource_path('js/pages/welcome.tsx')))->not->toContain('laravel.com')
        ->and(file_get_contents(resource_path('js/app.tsx')))->not->toContain("|| 'Laravel'")
        ->and(file_get_contents(resource_path('views/app.blade.php')))->not->toContain("'Laravel'");
});

test('the site uses the shop logo for the tab icon and share image', function () {
    $html = $this->get(route('home'))->assertOk()->getContent();

    expect($html)->toContain('/favicon.ico')
        ->toContain('/favicon-32.png')
        ->toContain('/apple-touch-icon.png')
        ->toContain('/og-image.png')
        ->and(file_exists(public_path('logo.png')))->toBeTrue()
        ->and(file_exists(public_path('favicon.ico')))->toBeTrue()
        ->and(file_exists(public_path('apple-touch-icon.png')))->toBeTrue()
        ->and(file_exists(public_path('og-image.png')))->toBeTrue()
        ->and(file_exists(public_path('favicon.svg')))->toBeFalse();
});
