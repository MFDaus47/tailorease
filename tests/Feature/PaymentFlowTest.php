<?php

use App\Models\AppNotification;
use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** A tiny but real PNG, so content sniffing sees an image. GD is not installed here. */
function receiptPng(string $name = 'receipt.png'): UploadedFile
{
    $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==');

    return UploadedFile::fake()->createWithContent($name, $png);
}

function submitDeposit($test, User $customer, Order $order, array $extra = [])
{
    return $test->actingAs($customer)->post(route('orders.payments.store', $order), [
        'kind' => 'deposit',
        'method' => 'bank_transfer',
        'reference' => 'MBB-20261205-001',
        'receipt' => receiptPng(),
        ...$extra,
    ]);
}

beforeEach(function () {
    Storage::fake('local');
    Storage::fake('public');
});

test('a customer submits a deposit and the order waits for the tailor to verify it', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    submitDeposit($this, $customer, $order, ['amount_sen' => 1, 'status' => 'verified'])
        ->assertRedirect(route('orders.payment-success', $order));

    $payment = Payment::query()->firstOrFail();

    expect($payment->status)->toBe('pending')
        ->and($payment->kind)->toBe('deposit')
        ->and($payment->method)->toBe('bank_transfer')
        ->and($payment->reference)->toBe('MBB-20261205-001')
        ->and($payment->amount_sen)->toBe($order->deposit_sen)
        ->and($payment->submitted_by)->toBe((string) $customer->id)
        ->and($payment->verified_by)->toBeNull()
        ->and($order->fresh()->status)->toBe('accepted');

    expect(AppNotification::query()->where('user_id', (string) $tailor->id)->where('order_id', (string) $order->id)->count())->toBe(1);
});

test('the receipt is kept on the private disk, never the public one', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    submitDeposit($this, $customer, $order)->assertRedirect();

    $path = Payment::query()->firstOrFail()->receipt_path;

    expect($path)->toStartWith('payment-receipts/');
    Storage::disk('local')->assertExists($path);
    Storage::disk('public')->assertMissing($path);
});

test('a transfer needs a reference but cash does not', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    $this->actingAs($customer)
        ->post(route('orders.payments.store', $order), ['kind' => 'deposit', 'method' => 'duitnow'])
        ->assertSessionHasErrors('reference');

    $this->actingAs($customer)
        ->post(route('orders.payments.store', $order), ['kind' => 'deposit', 'method' => 'card', 'reference' => 'x'])
        ->assertSessionHasErrors('method');

    expect(Payment::query()->count())->toBe(0);

    $this->actingAs($customer)
        ->post(route('orders.payments.store', $order), ['kind' => 'deposit', 'method' => 'cash'])
        ->assertRedirect(route('orders.payment-success', $order));

    expect(Payment::query()->firstOrFail()->method)->toBe('cash');
});

test('a receipt must be a small image or PDF', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    submitDeposit($this, $customer, $order, ['receipt' => UploadedFile::fake()->createWithContent('shell.php', '<?php echo 1;')])
        ->assertSessionHasErrors('receipt');
    // A real file, because the fake one takes its type from the name instead of the content.
    $disguised = tempnam(sys_get_temp_dir(), 'rcpt');
    file_put_contents($disguised, 'plain text pretending to be a picture');
    submitDeposit($this, $customer, $order, ['receipt' => new UploadedFile($disguised, 'notes.png', null, null, true)])
        ->assertSessionHasErrors('receipt');
    unlink($disguised);
    submitDeposit($this, $customer, $order, ['receipt' => UploadedFile::fake()->create('big.pdf', 6000, 'application/pdf')])
        ->assertSessionHasErrors('receipt');

    expect(Payment::query()->count())->toBe(0);
});

test('a payment is only taken at the right stage', function () {
    $customer = User::factory()->create();
    $pending = Order::factory()->forCustomer($customer)->pending()->create();
    $accepted = Order::factory()->forCustomer($customer)->accepted()->create();

    submitDeposit($this, $customer, $pending)->assertRedirect(route('orders.payment-failed', $pending));
    $this->actingAs($customer)
        ->post(route('orders.payments.store', $accepted), ['kind' => 'balance', 'method' => 'cash'])
        ->assertRedirect(route('orders.payment-failed', $accepted));

    expect(Payment::query()->count())->toBe(0);
});

test('submitting the same payment twice keeps one payment', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    submitDeposit($this, $customer, $order)->assertRedirect(route('orders.payment-success', $order));
    submitDeposit($this, $customer, $order)->assertRedirect(route('orders.payment-failed', $order));

    expect(Payment::query()->count())->toBe(1);
});

test('the database refuses a second live payment of the same kind for an order', function () {
    $indexes = collect(iterator_to_array(DB::connection('mongodb')->getCollection('payments')->listIndexes()))
        ->mapWithKeys(fn ($index) => [$index->getName() => $index]);

    $live = $indexes->first(fn ($index) => isset($index['key']['active_key']));

    expect($live)->not->toBeNull()
        ->and($live->isUnique())->toBeTrue()
        ->and(isset($live['partialFilterExpression']))->toBeTrue();
});

test('a tailor verifies the deposit and the order moves to deposit paid', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    submitDeposit($this, $customer, $order);
    $payment = Payment::query()->firstOrFail();

    $this->actingAs($tailor)->post(route('payments.verify', $payment))->assertRedirect();

    $payment = $payment->fresh();
    $order = $order->fresh();
    $last = collect($order->status_history)->last();

    expect($payment->status)->toBe('verified')
        ->and($payment->verified_by)->toBe((string) $tailor->id)
        ->and($payment->verified_at)->not->toBeNull()
        ->and($order->status)->toBe('deposit_paid')
        ->and($last['to'])->toBe('deposit_paid')
        ->and($last['by_role'])->toBe('tailor');

    expect(AppNotification::query()->where('user_id', (string) $customer->id)->where('title', 'Deposit verified')->count())->toBe(1);
});

test('a second verify is refused and adds no history', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    submitDeposit($this, $customer, $order);
    $payment = Payment::query()->firstOrFail();
    $before = count($order->fresh()->status_history);

    $this->actingAs($tailor)->post(route('payments.verify', $payment))->assertRedirect();
    $this->actingAs($tailor)->post(route('payments.verify', $payment))->assertStatus(409);

    expect(count($order->fresh()->status_history))->toBe($before + 1)
        ->and($order->fresh()->status)->toBe('deposit_paid');
});

test('a tailor rejects a payment with a reason and the customer can submit again', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    submitDeposit($this, $customer, $order);
    $payment = Payment::query()->firstOrFail();

    $this->actingAs($tailor)->post(route('payments.reject', $payment), [])->assertSessionHasErrors('reason');
    expect($payment->fresh()->status)->toBe('pending');

    $this->actingAs($tailor)->post(route('payments.reject', $payment), ['reason' => 'Amount did not arrive'])->assertRedirect();

    expect($payment->fresh()->status)->toBe('rejected')
        ->and($payment->fresh()->note)->toBe('Amount did not arrive')
        ->and($order->fresh()->status)->toBe('accepted');

    submitDeposit($this, $customer, $order, ['reference' => 'MBB-SECOND'])->assertRedirect(route('orders.payment-success', $order));

    expect(Payment::query()->count())->toBe(2)
        ->and(Payment::query()->where('status', 'pending')->count())->toBe(1);
});

test('only a tailor may verify or reject, and only a verified payment counts', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    submitDeposit($this, $customer, $order);
    $payment = Payment::query()->firstOrFail();

    $this->actingAs($customer)->post(route('payments.verify', $payment))->assertForbidden();
    $this->actingAs($customer)->post(route('payments.reject', $payment), ['reason' => 'x'])->assertForbidden();

    expect($payment->fresh()->status)->toBe('pending')
        ->and($order->fresh()->status)->toBe('accepted');
});

test('the receipt can be opened by its customer and a tailor, nobody else', function () {
    $customer = User::factory()->create();
    $stranger = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    submitDeposit($this, $customer, $order);
    $payment = Payment::query()->firstOrFail();

    $this->actingAs($customer)->get(route('payments.receipt', $payment))->assertOk();
    $this->actingAs($tailor)->get(route('payments.receipt', $payment))->assertOk();
    $this->actingAs($stranger)->get(route('payments.receipt', $payment))->assertNotFound();
    auth()->logout();
    $this->get(route('payments.receipt', $payment))->assertRedirect();
});

test('a tailor cannot mark a deposit paid by hand', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->accepted()->create();

    $this->actingAs($tailor)
        ->post(route('all-orders.update-status', $order), ['status' => 'deposit_paid'])
        ->assertRedirect()->assertInertiaFlash('toast.type', 'error');

    expect($order->fresh()->status)->toBe('accepted');
});

test('an order cannot be completed until the verified payments cover its total', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->ready()->create();
    Payment::factory()->create(['order_id' => (string) $order->id, 'kind' => 'deposit', 'amount_sen' => $order->deposit_sen]);
    Payment::factory()->pending()->balance()->create(['order_id' => (string) $order->id, 'amount_sen' => $order->remaining_balance_sen]);

    $this->actingAs($tailor)->post(route('all-orders.update-status', $order), ['status' => 'completed'])->assertSessionHasErrors('override_reason');
    expect($order->fresh()->status)->toBe('ready');

    Payment::query()->where('kind', 'balance')->firstOrFail()->update(['status' => 'verified']);

    $this->actingAs($tailor)->post(route('all-orders.update-status', $order), ['status' => 'completed'])->assertRedirect();
    expect($order->fresh()->status)->toBe('completed');
});

test('a tailor can complete an unpaid order only with a logged reason', function () {
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->ready()->create();

    $this->actingAs($tailor)
        ->post(route('all-orders.update-status', $order), ['status' => 'completed', 'override_reason' => ' '])
        ->assertSessionHasErrors('override_reason');

    $this->actingAs($tailor)
        ->post(route('all-orders.update-status', $order), ['status' => 'completed', 'override_reason' => 'Paid in cash at the shop'])
        ->assertRedirect();

    $last = collect($order->fresh()->status_history)->last();

    expect($order->fresh()->status)->toBe('completed')
        ->and($last['note'])->toContain('Paid in cash at the shop')
        ->and($last['note'])->toContain('without full verified payment');
});

test('checkout shows how to pay and no card form', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    $this->actingAs($customer)
        ->get(route('orders.checkout', $order))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('Checkout')
            ->where('methods', ['bank_transfer', 'duitnow', 'cash'])
            ->has('instructions.bank_name')
            ->has('instructions.account_number')
            ->where('pending', null));
});

test('the order page lists payments and stops offering to pay while one waits', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    submitDeposit($this, $customer, $order);

    $this->actingAs($customer)
        ->get(route('order-tracking', $order))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('viewer.canPayDeposit', false)
            ->has('payments', 1)
            ->where('payments.0.status', 'pending')
            ->where('payments.0.reference', 'MBB-20261205-001')
            ->where('payments.0.hasReceipt', true));
});

test('payments made before verification existed become verified legacy payments', function () {
    $mongo = DB::connection('mongodb');
    $mongo->table('payments')->insert(['order_id' => 'o1', 'amount_sen' => 7000, 'kind' => 'deposit', 'recorded_by' => 'u1']);
    $mongo->table('payments')->insert(['order_id' => 'o1', 'amount_sen' => 7000, 'kind' => 'deposit', 'recorded_by' => 'u1']);

    $migration = require database_path('migrations/2026_12_05_000004_payment_verification.php');
    $migration->up();
    $migration->up(); // safe to run again

    $rows = $mongo->table('payments')->get()->map(fn ($row) => (array) $row);

    expect($rows->pluck('status')->unique()->all())->toBe(['verified'])
        ->and($rows->pluck('method')->unique()->all())->toBe(['legacy'])
        ->and($rows->pluck('submitted_by')->unique()->all())->toBe(['u1'])
        ->and($rows->pluck('active_key')->filter()->count())->toBe(1);
});

test('the balance is the total less what has been verified', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->ready()->create();
    // A deposit that was verified for less than the order's own deposit figure.
    Payment::factory()->create(['order_id' => (string) $order->id, 'kind' => 'deposit', 'amount_sen' => 1000]);

    $this->actingAs($customer)
        ->post(route('orders.payments.store', $order), ['kind' => 'balance', 'method' => 'cash'])
        ->assertRedirect(route('orders.payment-success', $order));

    expect(Payment::query()->where('kind', 'balance')->firstOrFail()->amount_sen)->toBe($order->total_sen - 1000);
});

test('an order that is fully paid takes no more payments', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->ready()->create();
    Payment::factory()->create(['order_id' => (string) $order->id, 'kind' => 'deposit', 'amount_sen' => $order->total_sen]);

    $this->actingAs($customer)
        ->post(route('orders.payments.store', $order), ['kind' => 'balance', 'method' => 'cash'])
        ->assertRedirect(route('orders.payment-failed', $order));

    expect(Payment::query()->where('kind', 'balance')->count())->toBe(0);
});

test('a tailor can record cash at the shop and it counts at once', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    $this->actingAs($customer)->post(route('payments.record', $order), ['kind' => 'deposit'])->assertForbidden();

    $this->actingAs($tailor)->post(route('payments.record', $order), ['kind' => 'deposit'])->assertRedirect();

    $payment = Payment::query()->firstOrFail();

    expect($payment->method)->toBe('cash')
        ->and($payment->status)->toBe('verified')
        ->and($payment->amount_sen)->toBe($order->deposit_sen)
        ->and($payment->verified_by)->toBe((string) $tailor->id)
        ->and($order->fresh()->status)->toBe('deposit_paid');

    $this->actingAs($tailor)->post(route('payments.record', $order), ['kind' => 'deposit'])->assertRedirect()->assertInertiaFlash('toast.type', 'error');
    expect(Payment::query()->count())->toBe(1);
});

test('tailors get a list of payments waiting to be verified', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    Payment::factory()->pending()->create(['order_id' => (string) $order->id, 'amount_sen' => $order->deposit_sen]);
    Payment::factory()->create(['order_id' => (string) Order::factory()->create()->id]);

    $this->actingAs($customer)->get(route('payments.index'))->assertForbidden();

    $this->actingAs($tailor)
        ->get(route('payments.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('PaymentsToVerify')
            ->has('payments', 1)
            ->where('payments.0.orderId', (string) $order->id)
            ->where('payments.0.orderNumber', $order->number)
            ->where('payments.0.status', 'pending'));
});

test('payments are indexed by order and status', function () {
    $keys = collect(iterator_to_array(DB::connection('mongodb')->getCollection('payments')->listIndexes()))
        ->map(fn ($index) => array_keys((array) $index['key']))
        ->all();

    expect($keys)->toContain(['order_id', 'status'])->toContain(['status', 'created_at']);
});

test('an order says when a payment is on its way, so nobody is asked to pay twice', function () {
    $customer = User::factory()->create();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();
    $says = function (?string $pending) use ($customer, $order): void {
        $this->actingAs($customer)->get(route('order-tracking', $order))->assertInertia(fn ($page) => $page->where('order.paymentPending', $pending));
        $this->actingAs($customer)->get(route('my-orders'))->assertInertia(fn ($page) => $page->where('orders.0.paymentPending', $pending));
        $this->actingAs($customer)->get(route('dashboard'))->assertInertia(fn ($page) => $page->where('orders.0.paymentPending', $pending));
    };

    $says(null);

    submitDeposit($this, $customer, $order);
    $says('shop');

    $this->actingAs($tailor)->post(route('payments.verify', Payment::query()->firstOrFail()))->assertRedirect();
    $says(null);
});

test('an online payment that was started and not finished is not the shop\'s to confirm', function () {
    $order = Order::factory()->accepted()->create();
    Payment::factory()->pending()->create(['order_id' => (string) $order->id, 'method' => 'chip']);

    $this->actingAs(User::factory()->tailor()->create())->get(route('order-tracking', $order))
        ->assertInertia(fn ($page) => $page->where('order.paymentPending', 'online'));
});

test('checkout asks for nothing once the balance is paid', function (string $method) {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->ready()->create();
    Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => $order->deposit_sen]);
    Payment::factory()->balance()->create(['order_id' => (string) $order->id, 'method' => $method, 'amount_sen' => $order->total_sen - $order->deposit_sen]);

    $this->actingAs($customer)->get(route('orders.checkout', $order))
        ->assertInertia(fn ($page) => $page->where('kind', null)->where('pending', null)->where('amount', 0));
})->with(['bank_transfer', 'chip']);

test('payment details that are not filled in are left out, not shown as empty boxes', function () {
    config(['payment.instructions' => ['bank_name' => '', 'account_name' => null, 'account_number' => '', 'duitnow_id' => '0123456789']]);
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    $this->actingAs($customer)->get(route('orders.checkout', $order))
        ->assertInertia(fn ($page) => $page->where('instructions.bank_name', null)->where('instructions.duitnow_id', '0123456789'));
});

test('the thank-you page needs a payment to thank for', function () {
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->accepted()->create();

    $this->actingAs($customer)->get(route('orders.payment-success', $order))->assertRedirect(route('order-tracking', $order));
});
