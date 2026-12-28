<?php

use App\Models\Order;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Laravel\Passkeys\Passkeys;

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
    foreach (['city', 'studio', 'sunset', 'dawn'] as $map) {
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
    'orders' => ['orders', fn ($t) => $t->post(route('orders.store'), []), 10],
    'designs' => ['designs', fn ($t) => $t->post(route('designs.store'), []), 20],
    'payments' => ['payments', fn ($t, $order) => $t->post(route('orders.payments.store', $order), []), 5],
]);

test('a busy tailor does not run out of tries on a page they have not used', function () {
    $tailor = User::factory()->tailor()->create();
    $customer = User::factory()->create();

    for ($i = 0; $i < 7; $i++) {
        $this->actingAs($tailor)->post(route('users.verification', $customer));
    }

    $this->actingAs($tailor)->get(route('profile.export'))->assertOk();
});

test('registering is limited per address', function () {
    for ($i = 0; $i < 30; $i++) {
        expect($this->post(route('register.store'), [])->getStatusCode())->not->toBe(429);
    }

    $this->post(route('register.store'), [])->assertStatus(429);
});

test('behind the web server\'s proxy each visitor counts as themselves', function () {
    $from = fn (string $visitor) => $this->withServerVariables(['REMOTE_ADDR' => '172.18.0.1'])
        ->withHeaders(['X-Forwarded-For' => $visitor, 'X-Forwarded-Proto' => 'https', 'X-Forwarded-Host' => 'shop.test']);

    for ($i = 0; $i < 31; $i++) {
        $last = $from('203.0.113.7')->post(route('register.store'), []);
    }

    $last->assertStatus(429);
    expect($from('203.0.113.8')->post(route('register.store'), [])->getStatusCode())->not->toBe(429);
});

test('addresses are written as https when the proxy says so, and a stranger cannot say so', function (string $sender, string $address) {
    $this->withServerVariables(['REMOTE_ADDR' => $sender])
        ->withHeaders(['X-Forwarded-Proto' => 'https', 'X-Forwarded-Host' => 'shop.test', 'X-Forwarded-For' => '203.0.113.7'])
        ->get('http://direct.test/dashboard')
        ->assertRedirect($address.'/login');
})->with([
    'the proxy on the same machine' => ['127.0.0.1', 'https://shop.test'],
    'the proxy as Docker shows it' => ['172.18.0.1', 'https://shop.test'],
    'someone who skips the proxy' => ['198.51.100.20', 'http://direct.test'],
]);

test('the visitor is found behind Cloudflare, and nobody else can claim an address', function (string $sender, array $headers, string $visitor) {
    Route::get('/_visitor', fn (Request $request) => $request->ip());

    $this->withServerVariables(['REMOTE_ADDR' => $sender])->withHeaders($headers)
        ->get('/_visitor')
        ->assertContent($visitor);
})->with([
    'Cloudflare, then the web server' => ['172.18.0.1', ['X-Forwarded-For' => '172.71.26.33', 'CF-Connecting-IP' => '203.0.113.7'], '203.0.113.7'],
    'Cloudflare, then a web server that keeps the list' => ['172.18.0.1', ['X-Forwarded-For' => '203.0.113.7, 172.71.26.33', 'CF-Connecting-IP' => '203.0.113.7'], '203.0.113.7'],
    'Cloudflare straight to the app' => ['172.71.26.33', ['CF-Connecting-IP' => '203.0.113.7'], '203.0.113.7'],
    'Cloudflare for a visitor on IPv6' => ['172.18.0.1', ['X-Forwarded-For' => '2400:cb00::1', 'CF-Connecting-IP' => '2001:db8::7'], '2001:db8::7'],
    'someone who skips Cloudflare' => ['172.18.0.1', ['X-Forwarded-For' => '198.51.100.20', 'CF-Connecting-IP' => '203.0.113.7'], '198.51.100.20'],
    'something that is not an address' => ['172.18.0.1', ['X-Forwarded-For' => '172.71.26.33', 'CF-Connecting-IP' => 'nobody'], '172.71.26.33'],
]);

test('a live site on https stays on https, whatever the web server in front says', function () {
    config(['app.url' => 'https://shop.test']);
    app()->detectEnvironment(fn () => 'production');

    $this->withServerVariables(['REMOTE_ADDR' => '172.18.0.1'])
        ->withHeaders(['X-Forwarded-Proto' => 'http'])
        ->get('http://shop.test/dashboard')
        ->assertRedirect('https://shop.test/login');
});

test('a server that says it is on https is believed over the header', function () {
    $this->withServerVariables(['REMOTE_ADDR' => '172.18.0.1', 'HTTPS' => 'on'])
        ->withHeaders(['X-Forwarded-Proto' => 'http'])
        ->get('https://shop.test/dashboard')
        ->assertRedirect('https://shop.test/login');
});

test('a server can name its own web servers to trust', function () {
    config(['trustedproxy.proxies' => '*']);

    $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.20'])
        ->withHeaders(['X-Forwarded-Proto' => 'https', 'X-Forwarded-For' => '203.0.113.7'])
        ->get('http://shop.test/dashboard')
        ->assertRedirect('https://shop.test/login');
});

test('other pages are not throttled by the register limit', function () {
    for ($i = 0; $i < 8; $i++) {
        expect($this->get(route('login'))->getStatusCode())->toBe(200);
    }
});

test('a passkey works on https even when APP_URL was written with http', function () {
    config(['passkeys.allowed_origins' => ['http://shop.test']]);

    expect(Passkeys::allowedOrigins())->toBe(['http://shop.test', 'https://shop.test']);
});
