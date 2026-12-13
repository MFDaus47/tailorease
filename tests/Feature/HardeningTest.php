<?php

use App\Models\Order;
use App\Models\User;

test('security headers are on every page', function () {
    $user = User::factory()->create();

    $response = $this->actingAs($user)->get(route('catalog'));

    $response->assertHeader('X-Content-Type-Options', 'nosniff')
        ->assertHeader('X-Frame-Options', 'DENY')
        ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    expect($response->headers->get('Permissions-Policy'))->toContain('camera=()');

    $policy = $response->headers->get('Content-Security-Policy-Report-Only') ?? $response->headers->get('Content-Security-Policy');
    expect($policy)->toContain("default-src 'self'")
        ->toContain("frame-ancestors 'none'")
        ->toContain("object-src 'none'")
        ->toContain('fonts.bunny.net')
        ->toMatch("/script-src [^;]*'nonce-[A-Za-z0-9+\/=]+'/");
});

test('the policy allows what the 3D studio needs without allowing eval', function () {
    $response = $this->actingAs(User::factory()->create())->get(route('catalog'));
    $policy = (string) ($response->headers->get('Content-Security-Policy-Report-Only') ?? $response->headers->get('Content-Security-Policy'));

    expect($policy)->toContain("'wasm-unsafe-eval'")->not->toContain("'unsafe-eval'");
    foreach (['potsdamer_platz_1k', 'studio_small_03_1k', 'venice_sunset_1k', 'kiara_1_dawn_1k'] as $map) {
        expect(public_path("hdri/{$map}.hdr"))->toBeFile();
    }
});

test('the nonce in the policy is the one on the page scripts', function () {
    $response = $this->actingAs(User::factory()->create())->get(route('catalog'));
    preg_match("/'nonce-([^']+)'/", (string) ($response->headers->get('Content-Security-Policy-Report-Only') ?? $response->headers->get('Content-Security-Policy')), $m);

    expect($response->getContent())->toContain('nonce="'.$m[1].'"');
});

test('the content policy is only enforced when switched on', function () {
    config(['security.csp_enforce' => true]);
    $enforced = $this->actingAs(User::factory()->create())->get(route('catalog'));
    expect($enforced->headers->has('Content-Security-Policy'))->toBeTrue()
        ->and($enforced->headers->has('Content-Security-Policy-Report-Only'))->toBeFalse();

    config(['security.csp_enforce' => false]);
    $watching = $this->actingAs(User::factory()->create())->get(route('catalog'));
    expect($watching->headers->has('Content-Security-Policy'))->toBeFalse();
});

test('HSTS is sent in production over https only', function () {
    $this->app['env'] = 'production';
    $this->get('https://localhost/')->assertHeader('Strict-Transport-Security');

    $this->app['env'] = 'testing';
    $this->get('https://localhost/')->assertHeaderMissing('Strict-Transport-Security');
});

test('a return path can never leave the site', function (string $return) {
    $user = User::factory()->create();
    $payload = [
        'name' => 'Mine',
        'product_type' => 'tshirt',
        'shirt_color' => '#ffffff',
        'elements' => accessElements(),
        'preview' => accessPreview(),
        'return' => $return,
    ];

    $response = $this->actingAs($user)->post(route('designs.store'), $payload);

    expect((string) $response->headers->get('Location'))->toStartWith(url('/order-form?design='));
    $this->actingAs($user)->get(route('designerPage', ['return' => $return]))
        ->assertInertia(fn ($page) => $page->where('returnTo', '/order-form'));
})->with(['/\evil.com', '\\evil.com', '//evil.com', 'https://evil.com', '/%5Cevil.com', "/\tevil.com", '/a/../../x', 'javascript:alert(1)']);

test('a normal return path still works', function () {
    $user = User::factory()->create();

    $this->actingAs($user)->get(route('designerPage', ['return' => '/orders/abc123/edit']))
        ->assertInertia(fn ($page) => $page->where('returnTo', '/orders/abc123/edit'));
    $this->actingAs($user)->get(route('designerPage', ['return' => '/order-form?product=abc']))
        ->assertInertia(fn ($page) => $page->where('returnTo', '/order-form?product=abc'));
});

test('writes are rate limited', function (string $name, callable $hit, int $limit) {
    $user = User::factory()->create();
    $order = Order::factory()->forCustomer($user)->create();

    for ($i = 0; $i < $limit; $i++) {
        expect($hit($this->actingAs($user), $order)->getStatusCode())->not->toBe(429);
    }

    expect($hit($this->actingAs($user), $order)->getStatusCode())->toBe(429);
})->with([
    'messages' => ['messages', fn ($t, $order) => $t->post(route('orders.messages.store', $order), ['body' => 'hi']), 30],
    'orders' => ['orders', fn ($t) => $t->post(route('orders.store'), []), 10],
    'designs' => ['designs', fn ($t) => $t->post(route('designs.store'), []), 20],
    'payments' => ['payments', fn ($t, $order) => $t->post(route('orders.payments.store', $order), []), 5],
]);

test('registering is limited per address', function () {
    for ($i = 0; $i < 5; $i++) {
        expect($this->post(route('register.store'), [])->getStatusCode())->not->toBe(429);
    }

    $this->post(route('register.store'), [])->assertStatus(429);
});

test('other pages are not throttled by the register limit', function () {
    for ($i = 0; $i < 8; $i++) {
        expect($this->get(route('login'))->getStatusCode())->toBe(200);
    }
});
