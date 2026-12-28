<?php

use App\Models\Order;
use App\Models\OrderAmendment;
use App\Models\Payment;
use App\Models\User;
use App\Notifications\OrderUpdate;
use App\Support\Amendments;
use App\Support\Documents;
use App\Support\OrderFormatter;
use Illuminate\Support\Facades\Notification;

beforeEach(function () {
    Notification::fake();
    $this->customer = User::factory()->create();
    $this->tailor = User::factory()->tailor()->create();
    // 10 x M at RM 50.00: total RM 500.00, deposit RM 250.00.
    $this->product = numbersProduct();
    $this->product->update(['base_price_sen' => 5000]);
});

function amendableOrder(string $status = 'deposit_paid', array $attributes = []): Order
{
    $order = Order::factory()->forCustomer(test()->customer)->forProduct(test()->product, ['M' => 10])->create(['status' => $status, ...$attributes]);

    if ($status !== 'accepted') {
        Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => 25000]);
    }

    return $order;
}

/** What the page posts: the sizes wanted, per order line. */
function changeTo(array $sizes, string $reason = 'Two more joined'): array
{
    return ['items' => [['sizes' => $sizes]], 'reason' => $reason];
}

function askFor(Order $order, array $sizes): ?OrderAmendment
{
    test()->actingAs(test()->customer)->post(route('orders.amendments.store', $order), changeTo($sizes));

    return OrderAmendment::query()->where('order_id', (string) $order->id)->orderByDesc('_id')->first();
}

function answer(OrderAmendment $amendment, string $action, array $data = [], ?User $as = null)
{
    $as ??= in_array($action, ['approve', 'reject'], true) ? test()->tailor : test()->customer;

    return test()->actingAs($as)->post(route("amendments.{$action}", $amendment), $data);
}

test('a request changes nothing until the tailor approves it', function () {
    $order = amendableOrder();
    $amendment = askFor($order, ['M' => 10, 'L' => 2]);

    expect($amendment->status)->toBe('pending')
        ->and($order->fresh()->total_sen)->toBe(50000)
        ->and($order->fresh()->open_amendment_id)->toBe((string) $amendment->id);

    answer($amendment, 'approve');
    $order = $order->fresh();

    expect($amendment->fresh()->status)->toBe('approved')
        ->and($order->total_sen)->toBe(60000)
        ->and($order->total_quantity)->toBe(12)
        ->and($order->deposit_sen)->toBe(25000)
        ->and($order->remaining_balance_sen)->toBe(35000)
        ->and((int) $order->items[0]['sizes']['L'])->toBe(2)
        ->and((int) $order->sizes['L'])->toBe(2)
        ->and($order->open_amendment_id)->toBeNull()
        ->and($order->status)->toBe('deposit_paid')
        ->and(Documents::forOrder($order)['amended'])->not->toBeNull();
    Notification::assertSentTo($this->tailor, OrderUpdate::class);
    Notification::assertSentTo($this->customer, OrderUpdate::class);
});

test('the order keeps its own prices when the catalog changes', function () {
    $order = amendableOrder();
    $this->product->update(['base_price_sen' => 9900]);

    answer(askFor($order, ['M' => 11]), 'approve');

    expect($order->fresh()->total_sen)->toBe(55000);
});

test('the new total may equal what was paid but not go below it', function () {
    $order = amendableOrder();

    $this->actingAs($this->customer)->post(route('orders.amendments.store', $order), changeTo(['M' => 4]))
        ->assertSessionHasErrors('items');
    expect(OrderAmendment::query()->count())->toBe(0)
        ->and($order->fresh()->open_amendment_id)->toBeNull();

    answer(askFor($order, ['M' => 5]), 'approve');

    expect($order->fresh()->total_sen)->toBe(25000)
        ->and($order->fresh()->remaining_balance_sen)->toBe(0);
});

test('a payment waiting for verification counts as paid', function () {
    $order = amendableOrder('accepted');
    Payment::factory()->pending()->create(['order_id' => (string) $order->id, 'amount_sen' => 25000]);

    $this->actingAs($this->customer)->post(route('orders.amendments.store', $order), changeTo(['M' => 4]))
        ->assertSessionHasErrors('items');
});

test('money paid after the request was sent stops an approval below it', function () {
    $order = amendableOrder('accepted');
    $amendment = askFor($order, ['M' => 4]);
    Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => 25000]);

    answer($amendment, 'approve')->assertInertiaFlash('toast.type', 'error');

    expect($amendment->fresh()->status)->toBe('pending')
        ->and($order->fresh()->total_sen)->toBe(50000);
});

test('before anything is paid the deposit is worked out again', function () {
    $order = amendableOrder('accepted');

    answer(askFor($order, ['M' => 4]), 'approve');

    expect($order->fresh()->total_sen)->toBe(20000)
        ->and($order->fresh()->deposit_sen)->toBe(10000);
});

test('bad quantities are refused', function (array $items) {
    $order = amendableOrder();

    $this->actingAs($this->customer)->post(route('orders.amendments.store', $order), ['items' => $items, 'reason' => 'x'])
        ->assertSessionHasErrors('items');
})->with([
    'nothing changed' => [[['sizes' => ['M' => 10]]]],
    'no pieces left' => [[['sizes' => ['M' => 0]]]],
    'a size not offered' => [[['sizes' => ['M' => 10, '9XL' => 1]]]],
    'a fraction' => [[['sizes' => ['M' => 10.5]]]],
    'too many' => [[['sizes' => ['M' => 1001]]]],
    'the wrong number of lines' => [[['sizes' => ['M' => 11]], ['sizes' => ['M' => 1]]]],
]);

test('only one request can be open at a time', function () {
    $order = amendableOrder();
    askFor($order, ['M' => 11]);
    askFor($order, ['M' => 12]);

    expect(OrderAmendment::query()->count())->toBe(1);
});

test('requests are allowed for 48 hours after production starts', function () {
    $order = amendableOrder();
    $this->actingAs($this->tailor)->post(route('all-orders.update-status', $order), ['status' => 'in_production']);

    $this->travel(47)->hours();
    expect(Amendments::problem($order->fresh()))->toBeNull();

    $this->travel(2)->hours();
    askFor($order, ['M' => 11]);
    expect(OrderAmendment::query()->count())->toBe(0);
});

test('a request sent in time can be answered after the window', function () {
    $order = amendableOrder();
    $this->actingAs($this->tailor)->post(route('all-orders.update-status', $order), ['status' => 'in_production']);
    $amendment = askFor($order, ['M' => 11]);

    $this->travel(5)->days();
    answer($amendment, 'approve');

    expect($order->fresh()->total_quantity)->toBe(11);
});

test('no request can be sent at other stages', function (string $status) {
    $order = amendableOrder($status);
    askFor($order, ['M' => 11]);

    expect(OrderAmendment::query()->count())->toBe(0);
})->with(['pending', 'quality_check', 'ready', 'completed', 'rejected', 'cancelled']);

test('an open request holds the next production step', function (string $from, string $to) {
    $order = amendableOrder('deposit_paid');

    if ($from === 'in_production') {
        $this->actingAs($this->tailor)->post(route('all-orders.update-status', $order), ['status' => 'in_production']);
    }

    $amendment = askFor($order, ['M' => 11]);

    $this->actingAs($this->tailor)->post(route('all-orders.update-status', $order), ['status' => $to])
        ->assertInertiaFlash('toast.type', 'error');
    expect($order->fresh()->status)->toBe($from);

    answer($amendment, 'reject', ['reason' => 'Already cut']);
    $this->actingAs($this->tailor)->post(route('all-orders.update-status', $order), ['status' => $to]);

    expect($order->fresh()->status)->toBe($to)
        ->and($order->fresh()->total_quantity)->toBe(10);
})->with([['deposit_paid', 'in_production'], ['in_production', 'quality_check']]);

test('the deposit can still be verified while a request is open', function () {
    $order = amendableOrder('accepted');
    $amendment = askFor($order, ['M' => 12]);
    $payment = Payment::factory()->pending()->create(['order_id' => (string) $order->id, 'amount_sen' => 25000]);

    $this->actingAs($this->tailor)->post(route('payments.verify', $payment));
    expect($order->fresh()->status)->toBe('deposit_paid');

    answer($amendment, 'approve');
    expect($order->fresh()->deposit_sen)->toBe(25000)->and($order->fresh()->total_sen)->toBe(60000);
});

test('new terms wait for the customer and apply when accepted', function () {
    $order = amendableOrder('deposit_paid', ['fulfilment' => 'delivery', 'delivery_address' => '1 Jalan', 'delivery_fee_sen' => 0]);
    $amendment = askFor($order, ['M' => 12]);
    $later = now()->addDays(40)->toDateString();

    answer($amendment, 'approve', ['due_date' => $later, 'delivery_fee' => '15']);
    expect($amendment->fresh()->status)->toBe('awaiting_customer')
        ->and($order->fresh()->total_sen)->toBe(50000);

    answer($amendment, 'accept');
    $order = $order->fresh();

    expect($amendment->fresh()->status)->toBe('approved')
        ->and($order->due_date->format('Y-m-d'))->toBe($later)
        ->and($order->delivery_fee_sen)->toBe(1500)
        ->and($order->total_sen)->toBe(61500)
        ->and($order->remaining_balance_sen)->toBe(36500);
});

test('declining or withdrawing new terms leaves the order alone', function (string $action, string $who, string $status) {
    $order = amendableOrder();
    $due = $order->due_date->format('Y-m-d');
    $amendment = askFor($order, ['M' => 12]);
    answer($amendment, 'approve', ['due_date' => now()->addDays(40)->toDateString()]);

    answer($amendment, $action, as: $this->{$who});

    expect($amendment->fresh()->status)->toBe($status)
        ->and($order->fresh()->total_sen)->toBe(50000)
        ->and($order->fresh()->due_date->format('Y-m-d'))->toBe($due)
        ->and($order->fresh()->open_amendment_id)->toBeNull();
})->with([
    ['decline', 'customer', 'declined'],
    ['withdraw', 'tailor', 'withdrawn'],
    ['withdraw', 'customer', 'withdrawn'],
]);

test('a tailor cannot withdraw a request the customer sent', function () {
    $order = amendableOrder();
    $amendment = askFor($order, ['M' => 12]);

    answer($amendment, 'withdraw', as: $this->tailor)->assertInertiaFlash('toast.type', 'error');

    expect($amendment->fresh()->status)->toBe('pending');
});

test('an answered request cannot be answered again', function () {
    $order = amendableOrder();
    $amendment = askFor($order, ['M' => 12]);
    answer($amendment, 'reject', ['reason' => 'No']);

    answer($amendment, 'approve')->assertInertiaFlash('toast.type', 'error');
    answer($amendment, 'accept')->assertInertiaFlash('toast.type', 'error');

    expect($amendment->fresh()->status)->toBe('rejected')
        ->and($order->fresh()->total_sen)->toBe(50000);
});

test('cancelling the order closes the request', function () {
    $order = amendableOrder();
    $amendment = askFor($order, ['M' => 12]);

    $this->actingAs($this->tailor)->post(route('orders.cancel', $order), ['reason' => 'No fabric', 'settlement' => 'refund']);

    expect($amendment->fresh()->status)->toBe('closed')
        ->and($order->fresh()->open_amendment_id)->toBeNull();
});

test('another customer cannot see or answer a request', function () {
    $order = amendableOrder();
    $amendment = askFor($order, ['M' => 12]);
    $other = User::factory()->create();

    $this->actingAs($other)->post(route('orders.amendments.store', $order), changeTo(['M' => 11]))->assertNotFound();

    foreach (['accept', 'decline', 'withdraw'] as $action) {
        answer($amendment, $action, as: $other)->assertNotFound();
    }

    answer($amendment, 'approve', as: $this->customer)->assertForbidden();
    expect($amendment->fresh()->status)->toBe('pending');
});

test('the order page offers the form only to the customer who can use it', function () {
    $order = amendableOrder();

    $this->actingAs($this->customer)->get(route('order-tracking', $order))
        ->assertInertia(fn ($page) => $page->where('amendable.paidSen', 25000)->where('amendable.totalSen', 50000)->where('order.changeRequest', null));
    $this->actingAs($this->tailor)->get(route('order-tracking', $order))
        ->assertInertia(fn ($page) => $page->where('amendable', null));

    askFor($order, ['M' => 12]);

    $this->actingAs($this->customer)->get(route('order-tracking', $order))
        ->assertInertia(fn ($page) => $page->where('amendable', null)->where('order.changeRequest', 'pending')->where('amendments.0.after.total', 600));
    $this->actingAs($this->tailor)->get(route('kanban'))
        ->assertInertia(fn ($page) => $page->where('counts.changes', 1)->where('orders.0.changeRequest', 'pending'));
});

test('the tailor\'s day lists requests waiting for the shop, not those waiting for the customer', function () {
    $order = amendableOrder();
    $amendment = askFor($order, ['M' => 12]);
    $changes = fn () => $this->actingAs($this->tailor)->get(route('tailor.dashboard'));

    $changes()->assertInertia(fn ($page) => $page->has('changes', 1)->where('changes.0.id', (string) $order->id));

    answer($amendment, 'approve', ['due_date' => now()->addDays(40)->toDateString()]);

    $changes()->assertInertia(fn ($page) => $page->has('changes', 0));
});

test('"Download my data" includes the customer\'s change requests', function () {
    $amendment = askFor(amendableOrder(), ['M' => 12]);
    $data = json_decode($this->actingAs($this->customer)->get(route('profile.export'))->streamedContent(), true);

    expect($data['change_requests'])->toHaveCount(1)
        ->and($data['change_requests'][0]['reason'])->toBe($amendment->reason);
});

test('an edited order gives its picture a new address', function () {
    $order = amendableOrder('accepted', ['has_design' => true, 'design_file_path' => 'designs/one.png']);
    $address = fn () => OrderFormatter::forCustomer($order->fresh())['designPreview'];
    $first = $address();

    $order->update(['design_file_path' => 'designs/two.png']);

    expect($address())->not->toBe($first)->toStartWith('/orders/'.$order->id.'/files/preview?v=');
});
