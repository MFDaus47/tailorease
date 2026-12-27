<?php

use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use App\Support\Documents;
use Illuminate\Support\Carbon;

function documentOrder(array $state = ['status' => 'pending'], ?User $customer = null): Order
{
    $customer ??= User::factory()->create(['name' => 'Aisyah Rahman', 'phone' => '0123456789', 'organisation' => 'Kelab Bola']);
    $product = numbersProduct();

    return Order::factory()->forCustomer($customer)->forProduct($product, ['M' => 4, 'L' => 2])->create($state + ['fulfilment' => 'delivery', 'delivery_address' => '1 Jalan Ampang, KL']);
}

test('an invoice is a PDF for the customer and the tailor, and not for anyone else', function () {
    $order = documentOrder();
    $customer = $order->customer;

    $response = $this->actingAs($customer)->get(route('orders.invoice', $order));
    $response->assertOk();
    expect($response->headers->get('Content-Type'))->toContain('application/pdf')
        ->and(substr($response->getContent(), 0, 5))->toBe('%PDF-');

    $this->actingAs(User::factory()->tailor()->create())->get(route('orders.invoice', $order))->assertOk();
    $this->actingAs(User::factory()->create())->get(route('orders.invoice', $order))->assertNotFound();
    auth()->logout();
    $this->get(route('orders.invoice', $order))->assertRedirect(route('login'));
});

test('it is a quotation before the deposit is paid and an invoice after', function (string $status, string $title) {
    $order = documentOrder(['status' => $status]);

    expect(Documents::forOrder($order)['title'])->toBe($title);
})->with([
    ['pending', 'Quotation'], ['accepted', 'Quotation'], ['rejected', 'Quotation'], ['cancelled', 'Quotation'],
    ['deposit_paid', 'Invoice'], ['in_production', 'Invoice'], ['ready', 'Invoice'], ['completed', 'Invoice'],
]);

test('the lines, totals, paid and outstanding are right', function () {
    $order = documentOrder(['status' => 'deposit_paid']);
    Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => (int) $order->deposit_sen]);
    Payment::factory()->pending()->balance()->create(['order_id' => (string) $order->id, 'amount_sen' => 9999]);
    $order = $order->fresh();

    $data = Documents::forOrder($order);
    $html = view('pdf.order', $data)->render();

    $unit = (int) $order->items[0]['base_price_sen'];
    expect($data['lines'])->toHaveCount(2)
        ->and($data['lines'][0])->toMatchArray(['product' => $order->items[0]['product_name'], 'size' => 'M', 'quantity' => 4, 'unit_sen' => $unit, 'amount_sen' => 4 * $unit])
        ->and($data['lines'][1])->toMatchArray(['size' => 'L', 'quantity' => 2, 'amount_sen' => 2 * $unit])
        ->and($data['total_sen'])->toBe((int) $order->total_sen)
        ->and($data['paid_sen'])->toBe((int) $order->deposit_sen)
        ->and($data['outstanding_sen'])->toBe((int) $order->total_sen - (int) $order->deposit_sen);

    expect($html)->toContain('Aisyah Rahman')->toContain('Kelab Bola')->toContain('0123456789')
        ->toContain('1 Jalan Ampang, KL')->toContain($order->number)
        ->toContain(number_format(((int) $order->total_sen) / 100, 2))
        ->toContain(e(config('tailorease.shop.name')));
});

test('a delivery fee is a line of its own', function () {
    $order = documentOrder(['status' => 'accepted']);
    $before = (int) $order->total_sen;
    $order->update(['delivery_fee_sen' => 1550, 'total_sen' => $before + 1550]);

    $data = Documents::forOrder($order->fresh());

    expect($data['delivery_fee_sen'])->toBe(1550)->and($data['total_sen'])->toBe($before + 1550);
    expect(view('pdf.order', $data)->render())->toContain('Delivery')->toContain('15.50');
});

test('dates are Malaysian dates', function () {
    Carbon::setTestNow('2026-12-31 16:30:00 UTC');
    $order = documentOrder();

    expect(Documents::forOrder($order)['date'])->toBe('1 Jan 2027');
    Carbon::setTestNow();
});

test('the invoice number is assigned once, in sequence, and kept', function () {
    $first = documentOrder(['status' => 'deposit_paid']);
    $second = documentOrder(['status' => 'deposit_paid']);

    $a = Documents::forOrder($first)['number'];
    $b = Documents::forOrder($second)['number'];

    expect($a)->toMatch('/^INV-\d{4}$/')->and($b)->toMatch('/^INV-\d{4}$/')->and($b)->not->toBe($a);
    expect(Documents::forOrder($first->fresh())['number'])->toBe($a);
    expect($first->fresh()->invoice_number)->toBe($a);
});

test('a quotation number follows the order number and uses no counter', function () {
    $order = documentOrder();

    expect(Documents::forOrder($order)['number'])->toBe('QT-'.substr((string) $order->number, 3));
    expect($order->fresh()->invoice_number)->toBeNull();
});

test('a receipt exists only for a verified payment, and only the right people see it', function () {
    $order = documentOrder(['status' => 'deposit_paid']);
    $paid = Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => (int) $order->deposit_sen]);
    $waiting = Payment::factory()->pending()->balance()->create(['order_id' => (string) $order->id]);
    $customer = $order->customer;

    $response = $this->actingAs($customer)->get(route('payments.receipt-pdf', $paid));
    $response->assertOk();
    expect($response->headers->get('Content-Type'))->toContain('application/pdf')
        ->and(substr($response->getContent(), 0, 5))->toBe('%PDF-');

    $this->actingAs($customer)->get(route('payments.receipt-pdf', $waiting))->assertNotFound();
    $this->actingAs(User::factory()->create())->get(route('payments.receipt-pdf', $paid))->assertNotFound();
    $this->actingAs(User::factory()->tailor()->create())->get(route('payments.receipt-pdf', $paid))->assertOk();
});

test('a receipt says what was paid, how, and what is still owed', function () {
    $order = documentOrder(['status' => 'deposit_paid']);
    $payment = Payment::factory()->create(['order_id' => (string) $order->id, 'kind' => 'deposit', 'method' => 'duitnow', 'reference' => 'REF-123', 'amount_sen' => (int) $order->deposit_sen]);

    $data = Documents::forReceipt($payment->fresh());
    $html = view('pdf.receipt', $data)->render();

    expect($data['number'])->toMatch('/^RC-\d{4}$/')
        ->and($data['amount_sen'])->toBe((int) $order->deposit_sen)
        ->and($data['outstanding_sen'])->toBe((int) $order->total_sen - (int) $order->deposit_sen);
    expect($html)->toContain('Receipt')->toContain($data['number'])->toContain('REF-123')->toContain('DuitNow')->toContain($order->number);
    expect(Documents::forReceipt($payment->fresh())['number'])->toBe($data['number']);
});

test('the order page links to the document the customer can have', function () {
    $order = documentOrder(['status' => 'deposit_paid']);

    $this->actingAs($order->customer)->get(route('order-tracking', $order))
        ->assertInertia(fn ($page) => $page->where('viewer.documentTitle', 'Invoice'));
});

test('shop details that are not filled in are left off the paper', function () {
    config(['tailorease.shop' => ['name' => 'Kedai Ali', 'ssm' => null, 'address' => null, 'phone' => '0312345678', 'email' => null]]);

    $html = view('pdf.order', Documents::forOrder(documentOrder()))->render();

    expect($html)->toContain('Kedai Ali')->toContain('<div>0312345678</div>')->not->toContain('SSM');
});
