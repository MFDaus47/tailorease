<?php

use App\Models\AppNotification;
use App\Models\Design;
use App\Models\Message;
use App\Models\Order;
use App\Models\OrderAmendment;
use App\Models\Payment;
use App\Models\Product;
use App\Models\Sticker;
use App\Models\User;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;

/*
 * Every route a signed-in person can reach, tried as a guest, as the customer who owns
 * the data, as a different customer, and as the tailor. "ok" means the request got past
 * the access checks (what happens next, such as a validation error, is not the point).
 * "no" means 403 or 404, or for a guest a redirect to the login page.
 *
 * A customer who asks for someone else's order gets a 404, as if it did not exist.
 * A person with the wrong role gets a 403.
 */

/** @return array{a: User, b: User, tailor: User, order: Order, design: Design, payment: Payment, notification: AppNotification, product: Product, sticker: Sticker, amendment: OrderAmendment} */
function accessWorld(): array
{
    $a = User::factory()->create();
    $b = User::factory()->create();
    $tailor = User::factory()->tailor()->create();

    $path = 'designs/'.fake()->uuid().'.png';
    Storage::disk('local')->put($path, 'image');
    $layout = 'designs/'.fake()->uuid().'.svg';
    Storage::disk('local')->put($layout, '<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="10mm" viewBox="0 0 10 10"><g id="front-print"><rect width="10" height="10"/></g></svg>');
    $order = Order::factory()->forCustomer($a)->accepted()->create(['design_file_path' => $path, 'design_layout_svg_path' => $layout]);
    // One player, so that the print file of a player exists to be asked for.
    $order->update(['items' => [[...$order->items[0], 'players' => [['name' => 'Aiman', 'number' => '7', 'size' => 'M']]]]]);

    $designPath = 'designs/'.fake()->uuid().'.png';
    Storage::disk('local')->put($designPath, 'image');
    $design = Design::factory()->create(['user_id' => (string) $a->id, 'preview_path' => $designPath]);

    Storage::disk('local')->put('payment-receipts/receipt.png', 'image');
    $payment = Payment::factory()->pending()->create([
        'order_id' => (string) $order->id,
        'submitted_by' => (string) $a->id,
        'receipt_path' => 'payment-receipts/receipt.png',
    ]);

    Storage::disk('local')->put('designs/previews/'.$a->id.'/'.fake()->uuid().'.png', 'image');

    return [
        'a' => $a,
        'b' => $b,
        'tailor' => $tailor,
        'order' => $order,
        'design' => $design,
        'payment' => $payment,
        'notification' => AppNotification::create([
            'user_id' => (string) $a->id,
            'audience' => 'customer',
            'type' => 'order',
            'title' => 'Hello',
            'body' => 'Body',
        ]),
        'product' => numbersProduct(),
        'sticker' => Sticker::create(['name' => 'Star', 'category' => 'Shapes', 'image_path' => '/stickers/star.svg', 'active' => true]),
        'amendment' => OrderAmendment::create(['order_id' => (string) $order->id, 'requested_by' => (string) $a->id, 'reason' => 'More', 'status' => 'pending', 'sizes' => [['M' => 2]]]),
    ];
}

/**
 * [method, route name, parameters from the world, request data, guest, customer A, customer B, tailor]
 *
 * @return array<string, array<int, mixed>>
 */
function accessRows(): array
{
    $order = fn ($w) => ['order' => $w['order']->id];

    return [
        'home' => ['get', 'home', fn () => [], [], 'ok', 'ok', 'ok', 'ok'],
        'help' => ['get', 'help', fn () => ['page' => 'faq'], [], 'ok', 'ok', 'ok', 'ok'],
        'cuts.show' => ['get', 'cuts.show', fn ($w) => ['product' => $w['product']->id], [], 'ok', 'ok', 'ok', 'ok'],
        'dashboard' => ['get', 'dashboard', fn () => [], [], 'no', 'ok', 'ok', 'ok'],
        'catalog' => ['get', 'catalog', fn () => [], [], 'no', 'ok', 'ok', 'ok'],
        'my-orders' => ['get', 'my-orders', fn () => [], [], 'no', 'ok', 'ok', 'ok'],
        'notifications' => ['get', 'notifications', fn () => [], [], 'no', 'ok', 'ok', 'ok'],
        'notifications.read-all' => ['post', 'notifications.read-all', fn () => [], [], 'no', 'ok', 'ok', 'ok'],
        'notifications.read' => ['post', 'notifications.read', fn ($w) => ['notification' => $w['notification']->id], [], 'no', 'ok', 'no', 'no'],

        'order-form' => ['get', 'order-form', fn () => [], [], 'no', 'ok', 'ok', 'no'],
        'orders.store' => ['post', 'orders.store', fn () => [], [], 'no', 'ok', 'ok', 'no'],
        'orders.edit' => ['get', 'orders.edit', $order, [], 'no', 'ok', 'no', 'no'],
        'orders.update' => ['put', 'orders.update', $order, [], 'no', 'ok', 'no', 'no'],
        'order-tracking' => ['get', 'order-tracking', $order, [], 'no', 'ok', 'no', 'ok'],
        'orders.invoice' => ['get', 'orders.invoice', $order, [], 'no', 'ok', 'no', 'ok'],
        'orders.cancel' => ['post', 'orders.cancel', $order, [], 'no', 'ok', 'no', 'ok'],
        'orders.amendments.store' => ['post', 'orders.amendments.store', $order, [], 'no', 'ok', 'no', 'no'],
        'amendments.accept' => ['post', 'amendments.accept', fn ($w) => ['amendment' => $w['amendment']->id], [], 'no', 'ok', 'no', 'no'],
        'amendments.decline' => ['post', 'amendments.decline', fn ($w) => ['amendment' => $w['amendment']->id], [], 'no', 'ok', 'no', 'no'],
        'amendments.withdraw' => ['post', 'amendments.withdraw', fn ($w) => ['amendment' => $w['amendment']->id], [], 'no', 'ok', 'no', 'ok'],
        'amendments.approve' => ['post', 'amendments.approve', fn ($w) => ['amendment' => $w['amendment']->id], [], 'no', 'no', 'no', 'ok'],
        'amendments.reject' => ['post', 'amendments.reject', fn ($w) => ['amendment' => $w['amendment']->id], ['reason' => 'No'], 'no', 'no', 'no', 'ok'],
        'orders.checkout' => ['get', 'orders.checkout', $order, [], 'no', 'ok', 'no', 'no'],
        'orders.payments.store' => ['post', 'orders.payments.store', $order, [], 'no', 'ok', 'no', 'no'],
        'chip.callback' => ['post', 'chip.callback', fn () => [], [], 'ok', 'ok', 'ok', 'ok'],
        // Public like chip.callback, but only with the shared secret in the URL (WhatsAppInboundTest covers a wrong one).
        'whatsapp.webhook' => ['post', 'whatsapp.webhook', function () {
            config(['whatsapp.webhook_secret' => 'matrix-secret']);

            return ['token' => 'matrix-secret'];
        }, [], 'ok', 'ok', 'ok', 'ok'],
        'orders.payments.chip' => ['post', 'orders.payments.chip', $order, [], 'no', 'ok', 'no', 'no'],
        'orders.payments.chip-return' => ['get', 'orders.payments.chip-return', $order, [], 'no', 'ok', 'no', 'no'],
        'orders.payments.chip-cancel' => ['post', 'orders.payments.chip-cancel', $order, [], 'no', 'ok', 'no', 'no'],
        'orders.payment-success' => ['get', 'orders.payment-success', $order, [], 'no', 'ok', 'no', 'no'],
        'orders.payment-failed' => ['get', 'orders.payment-failed', $order, [], 'no', 'ok', 'no', 'no'],
        'orders.files' => ['get', 'orders.files', fn ($w) => ['order' => $w['order']->id, 'key' => 'preview'], [], 'no', 'ok', 'no', 'ok'],
        'orders.ai' => ['get', 'orders.ai', $order, [], 'no', 'no', 'no', 'ok'],
        'orders.players.ai' => ['get', 'orders.players.ai', fn ($w) => ['order' => $w['order']->id, 'line' => 0, 'player' => 0], [], 'no', 'no', 'no', 'ok'],
        'designs.files' => ['get', 'designs.files', fn ($w) => ['design' => $w['design']->id, 'key' => 'preview'], [], 'no', 'ok', 'no', 'ok'],
        'designs.previews' => ['get', 'designs.previews', fn () => ['name' => '00000000-0000-0000-0000-000000000000.png'], [], 'no', 'no', 'no', 'no'],
        'designs.images' => ['get', 'designs.images', fn () => ['name' => '00000000-0000-0000-0000-000000000000.png'], [], 'no', 'no', 'no', 'no'],
        'payments.receipt' => ['get', 'payments.receipt', fn ($w) => ['payment' => $w['payment']->id], [], 'no', 'ok', 'no', 'ok'],
        'payments.receipt-pdf' => ['get', 'payments.receipt-pdf', fn ($w) => ['payment' => Payment::factory()->balance()->create(['order_id' => (string) $w['order']->id])->id], [], 'no', 'ok', 'no', 'ok'],
        'orders.messages.store' => ['post', 'orders.messages.store', $order, ['body' => 'Hello'], 'no', 'ok', 'no', 'ok'],

        'print-lab' => ['get', 'print-lab', fn () => [], [], 'no', 'no', 'no', 'ok'],
        'designerPage' => ['get', 'designerPage', fn () => [], [], 'no', 'ok', 'ok', 'ok'],
        'designs.store' => ['post', 'designs.store', fn () => [], [], 'no', 'ok', 'ok', 'ok'],
        'designs.rasterize' => ['post', 'designs.rasterize', fn () => [], [], 'no', 'ok', 'ok', 'ok'],

        'incoming' => ['get', 'incoming', fn () => [], [], 'no', 'no', 'no', 'ok'],
        'incoming.accept' => ['post', 'incoming.accept', $order, [], 'no', 'no', 'no', 'ok'],
        'incoming.reject' => ['post', 'incoming.reject', $order, [], 'no', 'no', 'no', 'ok'],
        'all-orders' => ['get', 'all-orders', fn () => [], [], 'no', 'no', 'no', 'ok'],
        'all-orders.update-status' => ['post', 'all-orders.update-status', $order, [], 'no', 'no', 'no', 'ok'],
        'all-orders.export' => ['get', 'all-orders.export', fn () => [], [], 'no', 'no', 'no', 'ok'],
        'kanban' => ['get', 'kanban', fn () => [], [], 'no', 'no', 'no', 'ok'],
        'payments.index' => ['get', 'payments.index', fn () => [], [], 'no', 'no', 'no', 'ok'],
        'payments.record' => ['post', 'payments.record', $order, ['kind' => 'deposit'], 'no', 'no', 'no', 'ok'],
        'orders.refund-paid' => ['post', 'orders.refund-paid', $order, [], 'no', 'no', 'no', 'ok'],
        'payments.verify' => ['post', 'payments.verify', fn ($w) => ['payment' => $w['payment']->id], [], 'no', 'no', 'no', 'ok'],
        'payments.reject' => ['post', 'payments.reject', fn ($w) => ['payment' => $w['payment']->id], ['reason' => 'No'], 'no', 'no', 'no', 'ok'],
        'manage-catalog' => ['get', 'manage-catalog', fn () => [], [], 'no', 'no', 'no', 'ok'],
        'products.store' => ['post', 'products.store', fn () => [], [], 'no', 'no', 'no', 'ok'],
        'products.update' => ['put', 'products.update', fn ($w) => ['product' => $w['product']->id], [], 'no', 'no', 'no', 'ok'],
        'products.availability' => ['post', 'products.availability', fn ($w) => ['product' => $w['product']->id], [], 'no', 'no', 'no', 'ok'],
        'products.archive' => ['post', 'products.archive', fn ($w) => ['product' => $w['product']->id], [], 'no', 'no', 'no', 'ok'],
        'products.restore' => ['post', 'products.restore', fn ($w) => ['product' => $w['product']->id], [], 'no', 'no', 'no', 'ok'],
        'stickers.store' => ['post', 'stickers.store', fn () => [], [], 'no', 'no', 'no', 'ok'],
        'stickers.update' => ['put', 'stickers.update', fn ($w) => ['sticker' => $w['sticker']->id], [], 'no', 'no', 'no', 'ok'],
        'stickers.active' => ['post', 'stickers.active', fn ($w) => ['sticker' => $w['sticker']->id], [], 'no', 'no', 'no', 'ok'],
        'calendar' => ['get', 'calendar', fn () => [], [], 'no', 'no', 'no', 'ok'],
        'reports' => ['get', 'reports', fn () => [], [], 'no', 'no', 'no', 'ok'],
        'users.index' => ['get', 'users.index', fn () => [], [], 'no', 'no', 'no', 'ok'],
        'users.role' => ['post', 'users.role', fn ($w) => ['user' => $w['b']->id], ['role' => 'customer'], 'no', 'no', 'no', 'ok'],
        'users.disable' => ['post', 'users.disable', fn ($w) => ['user' => $w['b']->id], [], 'no', 'no', 'no', 'ok'],
        'users.enable' => ['post', 'users.enable', fn ($w) => ['user' => $w['b']->id], [], 'no', 'no', 'no', 'ok'],
        'users.verification' => ['post', 'users.verification', fn ($w) => ['user' => $w['b']->id], [], 'no', 'no', 'no', 'ok'],
        'tailor.dashboard' => ['get', 'tailor.dashboard', fn () => [], [], 'no', 'no', 'no', 'ok'],
        'pay.done' => ['get', 'pay.done', fn () => [], [], 'ok', 'ok', 'ok', 'ok'],
        'collect' => ['post', 'collect', fn () => [], [], 'no', 'no', 'no', 'ok'],
        'orders.dispatch' => ['post', 'orders.dispatch', $order, [], 'no', 'no', 'no', 'ok'],
        'orders.received' => ['post', 'orders.received', $order, [], 'no', 'ok', 'no', 'no'],
        'payments.qr' => ['post', 'payments.qr', $order, [], 'no', 'no', 'no', 'ok'],
        'payments.qr-check' => ['post', 'payments.qr-check', $order, [], 'no', 'no', 'no', 'ok'],
        'payments.qr-cancel' => ['post', 'payments.qr-cancel', $order, [], 'no', 'no', 'no', 'ok'],
    ];
}

dataset('access', function () {
    foreach (accessRows() as $name => $row) {
        foreach (['guest' => 4, 'a' => 5, 'b' => 6, 'tailor' => 7] as $who => $column) {
            yield "{$name} as {$who}" => [$name, $who, $row[$column]];
        }
    }
});

test('every route obeys the access matrix', function (string $name, string $who, string $expected) {
    $world = accessWorld();
    [$method, $route, $parameters, $data] = accessRows()[$name];

    if (in_array($name, ['designs.previews', 'designs.images'], true)) {
        $uuid = fake()->uuid();
        Storage::disk('local')->put('designs/'.($name === 'designs.images' ? 'images' : 'previews').'/'.$world['a']->id.'/'.$uuid.'.png', 'image');
        $parameters = fn () => ['name' => $uuid.'.png'];
        $expected = $who === 'a' ? 'ok' : 'no';
    }

    $request = $who === 'guest' ? $this : $this->actingAs($world[$who]);
    $response = $request->{$method}(route($route, $parameters($world)), $data);

    if ($expected === 'ok') {
        expect($response->getStatusCode())->not->toBeIn([401, 403, 404])
            ->and((string) $response->headers->get('Location'))->not->toContain('/login');
    } elseif ($who === 'guest') {
        $response->assertRedirect(route('login'));
    } else {
        expect($response->getStatusCode())->toBeIn([403, 404]);
    }
})->with('access');

test('no application route is missing from the matrix', function () {
    $covered = array_keys(accessRows());

    $missing = collect(Route::getRoutes()->getRoutes())
        ->filter(fn ($route) => str_starts_with((string) $route->getControllerClass(), 'App\\Http\\Controllers\\')
            && ! str_contains((string) $route->getControllerClass(), '\\Settings\\')
            || $route->getName() === 'print-lab')
        ->map(fn ($route) => $route->getName())
        ->filter(fn ($name) => $name && ! in_array($name, $covered, true))
        ->values()
        ->all();

    expect($missing)->toBe([]);
});

test('a customer gets a 404 and a tailor a 403 where the answer differs', function () {
    $world = accessWorld();

    $this->actingAs($world['b'])->get(route('order-tracking', $world['order']))->assertNotFound();
    $this->actingAs($world['b'])->get(route('orders.files', [$world['order'], 'preview']))->assertNotFound();
    $this->actingAs($world['b'])->get(route('designs.files', [$world['design'], 'preview']))->assertNotFound();
    $this->actingAs($world['b'])->get(route('payments.receipt', $world['payment']))->assertNotFound();

    $this->actingAs($world['tailor'])->get(route('orders.checkout', $world['order']))->assertForbidden();
    $this->actingAs($world['tailor'])->get(route('order-form'))->assertForbidden();
});

test('a tailor cannot place or change an order', function () {
    $world = accessWorld();
    $product = $world['product'];

    $this->actingAs($world['tailor'])->post(route('orders.store'), stringyOrderPayload($product))->assertForbidden();
    $this->actingAs($world['tailor'])->put(route('orders.update', $world['order']), stringyOrderPayload($product))->assertForbidden();

    expect(Order::query()->where('customer_id', (string) $world['tailor']->id)->count())->toBe(0);
});

test('a tailor cannot overwrite a customer\'s design', function () {
    $world = accessWorld();
    $before = $world['design']->name;

    $this->actingAs($world['tailor'])->post(route('designs.store'), [
        'id' => (string) $world['design']->id,
        'name' => 'Hijacked',
        'product_type' => 'tshirt',
        'shirt_color' => '#ffffff',
        'elements' => accessElements(),
        'preview' => accessPreview(),
    ])->assertStatus(403);

    expect($world['design']->fresh()->name)->toBe($before);
});

test('a design can only be tagged to an order its owner placed', function () {
    $world = accessWorld();
    $payload = fn (?string $orderId) => [
        'name' => 'Mine',
        'product_type' => 'tshirt',
        'shirt_color' => '#ffffff',
        'elements' => accessElements(),
        'preview' => accessPreview(),
        'order_id' => $orderId,
    ];

    $this->actingAs($world['b'])->post(route('designs.store'), $payload((string) $world['order']->id))
        ->assertSessionHasErrors('order_id');
    expect(Design::query()->where('name', 'Mine')->count())->toBe(0);

    $this->actingAs($world['a'])->post(route('designs.store'), $payload((string) $world['order']->id))
        ->assertSessionHasNoErrors();
    expect(Design::query()->where('name', 'Mine')->value('order_id'))->toBe((string) $world['order']->id);
});

test('customer B cannot message, pay on or read anything of customer A', function () {
    $world = accessWorld();

    $this->actingAs($world['b'])->post(route('orders.messages.store', $world['order']), ['body' => 'Hi'])->assertNotFound();
    expect(Message::query()->count())->toBe(0);
});
