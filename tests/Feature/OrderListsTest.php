<?php

use App\Models\Design;
use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use App\Support\Notifier;
use Illuminate\Support\Carbon;

function csvRows(string $csv): array
{
    expect(str_starts_with($csv, "\xEF\xBB\xBF"))->toBeTrue();
    $handle = fopen('php://temp', 'r+');
    fwrite($handle, substr($csv, 3));
    rewind($handle);
    $rows = [];

    while (($row = fgetcsv($handle, escape: '')) !== false) {
        $rows[] = $row;
    }

    return $rows;
}

function exportCsv($test, User $tailor, array $query = []): array
{
    return csvRows($test->actingAs($tailor)->get(route('all-orders.export', $query))->streamedContent());
}

beforeEach(function () {
    Carbon::setTestNow('2027-01-10 04:00:00 UTC');
    $this->tailor = User::factory()->tailor()->create();
});
afterEach(fn () => Carbon::setTestNow());

test('all orders come 25 to a page, newest first, with the total', function () {
    Order::factory()->count(30)->sequence(fn ($s) => ['created_at' => now()->subMinutes(100 - $s->index)])->create();

    $this->actingAs($this->tailor)->get(route('all-orders'))->assertInertia(fn ($p) => $p
        ->has('orders', 25)
        ->where('pagination.total', 30)->where('pagination.lastPage', 2)->where('pagination.page', 1));

    $this->actingAs($this->tailor)->get(route('all-orders', ['page' => 2]))->assertInertia(fn ($p) => $p
        ->has('orders', 5)->where('pagination.page', 2));
});

test('the status, search and date filters narrow all orders and are echoed back', function () {
    $ali = User::factory()->create(['name' => 'Ali Hassan']);
    Order::factory()->forCustomer($ali)->create(['order_name' => 'Friday jerseys', 'created_at' => '2027-01-05 02:00:00']);
    Order::factory()->accepted()->create(['order_name' => 'Hoodies', 'created_at' => '2027-01-06 02:00:00']);
    Order::factory()->create(['order_name' => 'Aprons', 'created_at' => '2026-12-01 02:00:00', 'due_date' => '2027-03-01']);

    $names = fn (array $query) => collect($this->actingAs($this->tailor)->get(route('all-orders', $query))
        ->viewData('page')['props']['orders'])->pluck('name')->sort()->values()->all();

    expect($names(['status' => 'accepted']))->toBe(['Hoodies'])
        ->and($names(['search' => 'jersey']))->toBe(['Friday jerseys'])
        ->and($names(['search' => 'hassan']))->toBe(['Friday jerseys'])
        ->and($names(['from' => '2027-01-01']))->toBe(['Friday jerseys', 'Hoodies'])
        ->and($names(['to' => '2026-12-31']))->toBe(['Aprons'])
        ->and($names(['due_before' => '2027-02-01']))->not->toContain('Aprons')
        ->and($names(['search' => 'jersey', 'status' => 'accepted']))->toBe([]);

    $this->actingAs($this->tailor)->get(route('all-orders', ['status' => 'accepted', 'search' => 'hood']))
        ->assertInertia(fn ($p) => $p->where('filters.status', 'accepted')->where('filters.search', 'hood'));
});

test('a search with regular expression characters is treated as plain text', function () {
    Order::factory()->create(['order_name' => 'Plain']);

    $this->actingAs($this->tailor)->get(route('all-orders', ['search' => '.*']))
        ->assertOk()->assertInertia(fn ($p) => $p->has('orders', 0));
});

test('an invalid filter is refused', function (array $query) {
    $this->actingAs($this->tailor)->get(route('all-orders', $query))->assertSessionHasErrors(array_key_first($query));
})->with([
    'unknown status' => [['status' => 'banana']],
    'bad date' => [['from' => 'yesterday']],
    'a search that is an array' => [['search' => ['a']]],
]);

test('a customer sees only their own orders, paged and searchable', function () {
    $me = User::factory()->create();
    Order::factory()->forCustomer($me)->count(27)->create();
    Order::factory()->forCustomer($me)->create(['order_name' => 'Needle']);
    Order::factory()->create(['order_name' => 'Needle too']);

    $this->actingAs($me)->get(route('my-orders'))->assertInertia(fn ($p) => $p
        ->has('orders', 25)->where('pagination.total', 28));
    $this->actingAs($me)->get(route('my-orders', ['search' => 'needle']))->assertInertia(fn ($p) => $p
        ->has('orders', 1)->where('orders.0.name', 'Needle'));
});

test('notifications are paged', function () {
    $user = User::factory()->create();
    foreach (range(1, 30) as $i) {
        Notifier::to((string) $user->id, 'order', "Note {$i}", 'Body');
    }

    $this->actingAs($user)->get(route('notifications'))->assertInertia(fn ($p) => $p
        ->has('notifications', 25)->where('pagination.total', 30)->where('pagination.lastPage', 2));
    $this->actingAs($user)->get(route('notifications', ['page' => 2]))->assertInertia(fn ($p) => $p
        ->has('notifications', 5));
});

test('the tailor dashboard gets counts and the latest orders, not every order', function () {
    Order::factory()->count(7)->create(['created_at' => '2027-01-03 02:00:00']);
    Order::factory()->count(2)->inProduction()->create(['created_at' => '2026-12-03 02:00:00']);
    Order::factory()->rejected()->create(['created_at' => '2027-01-04 02:00:00']);

    $this->actingAs($this->tailor)->get(route('tailor.dashboard'))->assertInertia(fn ($p) => $p
        ->where('stats.total', 10)
        ->where('stats.statusCounts.pending', 7)
        ->where('stats.statusCounts.in_production', 2)
        ->where('stats.statusCounts.rejected', 1)
        ->where('stats.months', fn ($months) => collect($months)->pluck('key')->all() === ['2026-12', '2027-01']
            && collect($months)->firstWhere('key', '2027-01')['revenue'] > 0)
        ->missing('orders'));
});

test('the dashboard revenue leaves out rejected and cancelled orders', function () {
    Order::factory()->create(['total_sen' => 10000]);
    Order::factory()->rejected()->create(['total_sen' => 99900]);
    Order::factory()->create(['status' => 'cancelled', 'total_sen' => 55500]);

    $this->actingAs($this->tailor)->get(route('tailor.dashboard'))->assertInertia(fn ($p) => $p->where('stats.revenue', fn ($revenue) => $revenue == 100));
});

test('the export honours the filters', function () {
    Order::factory()->create(['order_name' => 'Keep']);
    Order::factory()->accepted()->create(['order_name' => 'Skip']);

    $rows = exportCsv($this, $this->tailor, ['status' => 'pending']);

    expect($rows)->toHaveCount(2)->and(collect($rows)->flatten()->contains('Skip'))->toBeFalse();
});

test('a two-product order exports as two rows with the right money', function () {
    $order = Order::factory()->multiItem()->create();
    Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => 5000]);
    $rows = exportCsv($this, $this->tailor);
    $header = array_flip($rows[0]);

    expect($rows)->toHaveCount(3)
        ->and($rows[1][$header['Product']])->toBe('Plain Tee')
        ->and($rows[2][$header['Product']])->toBe('Polo Shirt')
        ->and($rows[1][$header['Unit price']])->toBe('30.00')
        ->and($rows[2][$header['Unit price']])->toBe('45.00')
        ->and($rows[1][$header['Item quantity']])->toBe('3')
        ->and($rows[2][$header['Item subtotal']])->toBe('135.00')
        ->and($rows[2][$header['Size']])->toBe('S, L x2')
        ->and($rows[1][$header['Order ID']])->toBe($rows[2][$header['Order ID']])
        ->and($rows[1][$header['Total']])->toBe('225.00')
        ->and($rows[1][$header['Paid']])->toBe('50.00')
        ->and($rows[1][$header['Outstanding']])->toBe('175.00')
        ->and($rows[2][$header['Total']])->toBe('');
});

test('only verified payments count as paid in the export', function () {
    $order = Order::factory()->create(['total_sen' => 10000]);
    Payment::factory()->pending()->create(['order_id' => (string) $order->id, 'amount_sen' => 4000]);
    $rows = exportCsv($this, $this->tailor);
    $header = array_flip($rows[0]);

    expect($rows[1][$header['Paid']])->toBe('0.00')->and($rows[1][$header['Outstanding']])->toBe('100.00');
});

test('text that a spreadsheet would run as a formula is exported as text', function (string $value) {
    $customer = User::factory()->create(['name' => $value]);
    Order::factory()->forCustomer($customer)->create(['notes' => $value, 'order_name' => $value]);
    $rows = exportCsv($this, $this->tailor);
    $header = array_flip($rows[0]);

    expect($rows[1][$header['Notes']])->toBe("'".$value)->and($rows[1][$header['Customer']])->toBe("'".$value);
})->with(['=1+1', '+SUM(A1)', '-2+3', '@cmd', "\tTab", "\rReturn"]);

test('dates in the export are ISO dates in Malaysian time', function () {
    Order::factory()->create(['created_at' => '2027-01-04 17:00:00', 'due_date' => '2027-02-01']);
    $rows = exportCsv($this, $this->tailor);
    $header = array_flip($rows[0]);

    expect($rows[1][$header['Order Date']])->toBe('2027-01-05')->and($rows[1][$header['Due Date']])->toBe('2027-02-01');
});

test('a new order tells the tailor whether its picture is a studio print sheet', function () {
    $design = Design::factory()->create(['shirt_color' => '#112233', 'preview_layout' => 'sheet']);
    Order::factory()->create(['design_id' => (string) $design->id]);

    $this->actingAs(User::factory()->tailor()->create())->get(route('incoming'))
        ->assertInertia(fn ($page) => $page->where('orders.0.designSheet', true)->where('orders.0.designColor', '#112233'));
});
