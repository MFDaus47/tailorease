<?php

use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Carbon;

function verifiedPayment(Order $order, int $sen, string $at, string $kind = 'deposit'): void
{
    Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => $sen, 'verified_at' => Carbon::parse($at), 'kind' => $kind]);
}

/** Known values for a December–January report, in Malaysian time. */
function reportFixture(): void
{
    // Counts as order value: accepted, RM100.00, RM30.00 paid, RM70.00 outstanding.
    $a = Order::factory()->accepted()->create(['total_sen' => 10000, 'created_at' => '2026-12-15 02:00:00']);
    verifiedPayment($a, 3000, '2026-12-20 02:00:00');

    // Completed: two products, RM225.00, paid in full, finished 4 days after it was placed.
    $b = Order::factory()->multiItem()->create([
        'status' => 'completed',
        'created_at' => '2027-01-05 02:00:00',
        'status_history' => [['from' => 'ready', 'to' => 'completed', 'at' => Carbon::parse('2027-01-09 02:00:00')]],
    ]);
    verifiedPayment($b, 22500, '2027-01-08 02:00:00');

    // Pending and rejected orders are not order value.
    Order::factory()->create(['total_sen' => 5000, 'created_at' => '2027-01-06 02:00:00']);
    Order::factory()->rejected()->create(['total_sen' => 7000, 'created_at' => '2027-01-06 02:00:00']);

    // Cancelled: no order value, but the RM20.00 it paid was still collected, in January.
    $e = Order::factory()->create(['status' => 'cancelled', 'total_sen' => 9000, 'created_at' => '2026-12-20 02:00:00']);
    verifiedPayment($e, 2000, '2027-01-02 02:00:00');

    // Placed before the range, but a payment on it lands inside it.
    $f = Order::factory()->accepted()->create(['total_sen' => 4000, 'created_at' => '2026-10-01 02:00:00']);
    verifiedPayment($f, 1000, '2026-12-05 02:00:00');
}

function getReport($test, array $query = ['from' => '2026-12-01', 'to' => '2027-01-31'])
{
    $tailor = User::factory()->tailor()->create();

    return $test->actingAs($tailor)->get(route('reports', $query));
}

beforeEach(fn () => Carbon::setTestNow('2027-01-10 04:00:00 UTC'));
afterEach(fn () => Carbon::setTestNow());

test('the totals give order value, cash collected and what is still owed', function () {
    reportFixture();

    getReport($this)->assertInertia(fn ($p) => $p
        ->where('totals.orders', 5)
        ->where('totals.orderValue', fn ($v) => $v == 325)
        ->where('totals.collected', fn ($v) => $v == 285)
        ->where('totals.outstanding', fn ($v) => $v == 70)
        ->where('totals.completed', 1)
        ->where('totals.rejected', 1)
        ->where('totals.cancelled', 1)
        ->where('totals.avgLeadDays', fn ($v) => $v == 4));
});

test('each month has its own order value, cash collected and counts', function () {
    reportFixture();

    getReport($this)->assertInertia(fn ($p) => $p->where('months', function ($months) {
        $months = collect($months)->keyBy('key');

        return $months->keys()->all() === ['2026-12', '2027-01']
            && $months['2026-12']['orders'] === 2 && $months['2026-12']['orderValue'] == 100 && $months['2026-12']['collected'] == 40
            && $months['2027-01']['orders'] === 3 && $months['2027-01']['orderValue'] == 225 && $months['2027-01']['collected'] == 245
            && $months['2027-01']['completed'] === 1 && $months['2027-01']['rejected'] === 1 && $months['2026-12']['cancelled'] === 1;
    }));
});

test('the funnel counts every status, in order', function () {
    reportFixture();

    getReport($this)->assertInertia(fn ($p) => $p->where('funnel', fn ($funnel) => collect($funnel)->pluck('count', 'status')->all() === [
        'pending' => 1, 'accepted' => 1, 'deposit_paid' => 0, 'in_production' => 0, 'quality_check' => 0,
        'ready' => 0, 'completed' => 1, 'rejected' => 1, 'cancelled' => 1,
    ]));
});

test('products are counted in units and in value, only for orders that count', function () {
    reportFixture();

    getReport($this)->assertInertia(fn ($p) => $p->where('products', function ($products) {
        $products = collect($products)->keyBy('name');

        return $products['Plain Tee']['units'] === 3 && $products['Plain Tee']['value'] == 90
            && $products['Polo Shirt']['units'] === 3 && $products['Polo Shirt']['value'] == 135
            && $products['Polo Shirt']['orders'] === 1
            && $products->count() === 3; // plus the accepted order's own product; not the pending, rejected or cancelled ones
    }));
});

test('the range defaults to the last six Malaysian months and can be set', function () {
    getReport($this, [])->assertInertia(fn ($p) => $p
        ->where('range.from', '2026-08-01')->where('range.to', '2027-01-10')
        ->has('months', 6));

    getReport($this)->assertInertia(fn ($p) => $p->where('range.from', '2026-12-01')->has('months', 2));
});

test('a bad range is refused', function (array $query) {
    getReport($this, $query)->assertSessionHasErrors(array_key_first($query));
})->with([
    'backwards' => [['to' => '2027-01-01', 'from' => '2027-02-01']],
    'not a date' => [['from' => 'soon']],
    'longer than two years' => [['to' => '2027-01-01', 'from' => '2024-01-01']],
]);

test('an empty shop reports zeros, not errors', function () {
    getReport($this)->assertOk()->assertInertia(fn ($p) => $p
        ->where('totals.orders', 0)->where('totals.avgLeadDays', null)->has('products', 0));
});
