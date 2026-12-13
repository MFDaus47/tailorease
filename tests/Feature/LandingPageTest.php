<?php

test('the home page is Tailor-Ease, not the starter kit', function () {
    $this->get(route('home'))->assertOk()->assertInertia(fn ($p) => $p->component('welcome'));

    expect(file_get_contents(resource_path('js/pages/welcome.tsx')))->not->toContain('laravel.com')
        ->and(file_get_contents(resource_path('js/app.tsx')))->not->toContain("|| 'Laravel'")
        ->and(file_get_contents(resource_path('views/app.blade.php')))->not->toContain("'Laravel'");
});
