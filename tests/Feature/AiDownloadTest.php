<?php

use App\Models\Order;
use App\Models\User;
use App\Support\AiExport;
use Illuminate\Support\Facades\Storage;

function orderWithLayout(?string $svg = null): Order
{
    $path = 'designs/'.fake()->uuid().'.svg';
    Storage::disk('local')->put($path, $svg ?? '<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="80mm" viewBox="0 0 100 80"><svg x="0" y="0" width="100" height="80"><g id="front-print"><rect width="100" height="80" fill="#c81e3c"/></g></svg></svg>');

    return Order::factory()->accepted()->create(['design_layout_svg_path' => $path]);
}

it('gives the tailor an .ai named after the order', function () {
    $order = orderWithLayout();

    $response = $this->actingAs(User::factory()->tailor()->create())->get(route('orders.ai', $order));

    $response->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
    expect($response->headers->get('Content-Disposition'))->toContain('attachment')->toContain($order->number.'-print.ai')
        ->and(substr((string) $response->getContent(), 0, 5))->toBe('%PDF-');
});

it('does not give a customer the shop file', function () {
    $order = orderWithLayout();

    $this->actingAs(User::find($order->customer_id))->get(route('orders.ai', $order))->assertForbidden();
});

it('sends a guest to sign in', function () {
    $this->get(route('orders.ai', orderWithLayout()))->assertRedirect(route('login'));
});

it('answers 404 when the order has no stored layout', function () {
    $order = Order::factory()->accepted()->create();

    $this->actingAs(User::factory()->tailor()->create())->get(route('orders.ai', $order))->assertNotFound();
});

it('puts the order number, product and sizes in the INFO layer', function () {
    $order = orderWithLayout();
    $seen = new ArrayObject;
    app()->bind(AiExport::class, fn () => new class($seen) extends AiExport
    {
        public function __construct(private ArrayObject $seen) {}

        public function build(string $svg, array $info = [], ?string $original = null): string
        {
            $this->seen->exchangeArray($info);

            return '%PDF-fake';
        }
    });

    $this->actingAs(User::factory()->tailor()->create())->get(route('orders.ai', $order))->assertOk();

    $lines = $seen->getArrayCopy();

    expect($lines[0])->toBe($order->number)->and(implode(' ', $lines))->toContain($order->items[0]['product_name'])->toContain('M×');
});

it('shows an error toast, not an error page, when the file cannot be built', function () {
    $order = orderWithLayout('<svg xmlns="http://www.w3.org/2000/svg"');

    $this->actingAs(User::factory()->tailor()->create())->from('/all-orders')->get(route('orders.ai', $order))
        ->assertRedirect('/all-orders');
});
