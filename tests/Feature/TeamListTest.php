<?php

use App\Models\Design;
use App\Models\Order;
use App\Models\OrderAmendment;
use App\Models\User;
use App\Support\AiExport;
use App\Support\PlayerSheet;
use App\Support\TeamList;
use Illuminate\Support\Facades\Storage;

/** The order form sends the list as one JSON field. */
function teamOrder(array $players, array $sizes = ['M' => '1']): array
{
    return [
        'due_date' => now()->addDays(30)->format('Y-m-d'),
        'fulfilment' => 'pickup',
        'items' => [['product_id' => (string) test()->product->id, 'sizes' => $sizes, 'players' => json_encode($players)]],
    ];
}

function player(string $name, string $number, string $size): array
{
    return ['name' => $name, 'number' => $number, 'size' => $size];
}

/** A back piece as the designer writes it: the sample player at 50 mm in a 400 mm box that starts at 100 mm. */
function kitLayout(bool $marked = true, string $name = 'AIMAN'): string
{
    $mark = fn (string $line, int $top) => $marked ? " data-kit=\"{$line}\" data-kit-top=\"{$top}.00\" data-kit-room=\"400.00\"" : '';

    return '<svg xmlns="http://www.w3.org/2000/svg" width="500mm" height="700mm" viewBox="0 0 500 700"><svg x="0" y="0" width="500" height="700"><g transform="translate(0 48)"><g id="back-print">'
        .'<rect width="500" height="600" fill="#0b3d91"/>'
        .'<text font-size="50.00" font-family="&quot;Oswald&quot;, &quot;Inter&quot;, Arial, sans-serif" text-anchor="middle" letter-spacing="3.00" fill="#ffffff"'.$mark('name', 100).' xml:space="preserve"><tspan x="250.00" y="147.50">'.$name.'</tspan></text>'
        .'<text font-size="200.00" font-family="&quot;Oswald&quot;, &quot;Inter&quot;, Arial, sans-serif" text-anchor="middle" fill="#ffffff"'.$mark('number', 200).' xml:space="preserve"><tspan x="250.00" y="370.00">7</tspan></text>'
        .'<text font-size="20.00" font-family="&quot;Inter&quot;"><tspan x="250.00" y="550.00">FC PARIT RAJA</tspan></text>'
        .'</g></g></svg></svg>';
}

function orderWithTeam(array $players, ?string $svg = null, array $more = []): Order
{
    $path = 'designs/'.fake()->uuid().'.svg';
    Storage::disk('local')->put($path, $svg ?? kitLayout());
    $order = Order::factory()->forCustomer(test()->customer)->forProduct(test()->product, ['M' => count($players)])
        ->create(['status' => 'accepted', 'design_layout_svg_path' => $path, 'design_print_path' => $path, ...$more]);
    $items = $order->items;
    $items[0]['players'] = $players;
    $order->update(['items' => $items]);

    return $order->fresh();
}

beforeEach(function () {
    $this->customer = User::factory()->create();
    $this->tailor = User::factory()->tailor()->create();
    $this->product = numbersProduct();
});

test('the quantities and the price are counted from the list, not from the sizes sent with it', function () {
    $this->actingAs($this->customer)
        ->post(route('orders.store'), teamOrder([player('Aiman', '07', 'M'), player('Danish', '10', 'L'), player('Haziq', '1', 'L')], ['M' => '500']))
        ->assertSessionHasNoErrors();

    $order = Order::query()->where('customer_id', (string) $this->customer->id)->sole();

    expect($order->total_quantity)->toBe(3)
        ->and($order->total_sen)->toBe(3 * 3500)
        ->and($order->items[0]['sizes']['M'])->toBe(1)
        ->and($order->items[0]['sizes']['L'])->toBe(2)
        ->and(TeamList::of($order->items[0]))->toBe([player('Aiman', '07', 'M'), player('Danish', '10', 'L'), player('Haziq', '1', 'L')]);
});

test('a team of 300 fits in one request', function () {
    $players = array_map(fn (int $i) => player("Player {$i}", (string) $i, 'M'), range(1, 300));

    $this->actingAs($this->customer)->post(route('orders.store'), teamOrder($players))->assertSessionHasNoErrors();

    expect(Order::query()->sole()->total_quantity)->toBe(300);
});

test('a list the shop cannot use is refused', function (mixed $players) {
    $data = teamOrder([]);
    $data['items'][0]['players'] = is_string($players) ? $players : json_encode($players);

    $this->actingAs($this->customer)->post(route('orders.store'), $data)->assertSessionHasErrors('items.0.players');

    expect(Order::query()->count())->toBe(0);
})->with([
    'no players' => [[]],
    'only empty rows' => [[['name' => ' ', 'number' => '', 'size' => '']]],
    'no size' => [[['name' => 'Aiman', 'number' => '7', 'size' => '']]],
    'a size the cut does not have' => [[['name' => 'Aiman', 'number' => '7', 'size' => '9XL']]],
    'a number that is not one' => [[['name' => 'Aiman', 'number' => '7a', 'size' => 'M']]],
    'a very long name' => [[['name' => str_repeat('A', 31), 'number' => '7', 'size' => 'M']]],
    'a size with nobody in it' => [[['name' => '', 'number' => '', 'size' => 'M']]],
    'not a list' => ['hello'],
    'too many' => [array_fill(0, 301, ['name' => 'A', 'number' => '1', 'size' => 'M'])],
]);

test('editing an order can swap the list for plain quantities', function () {
    $this->actingAs($this->customer)->post(route('orders.store'), teamOrder([player('Aiman', '7', 'M')]));
    $order = Order::query()->sole();

    $this->get(route('orders.edit', $order))->assertInertia(fn ($page) => $page->where('orderToEdit.items.0.players.0.name', 'Aiman'));

    $data = teamOrder([], ['M' => '4']);
    unset($data['items'][0]['players']);
    $this->put(route('orders.update', $order), $data)->assertSessionHasNoErrors();

    expect($order->fresh()->total_quantity)->toBe(4)->and(TeamList::of($order->fresh()->items[0]))->toBe([]);
});

test('each player gets their own lettering and the rest of the shirt stays', function () {
    $svg = PlayerSheet::build(kitLayout(), player('Danish', '10', 'L'));

    expect($svg)->toContain('>DANISH<')->toContain('>10<')->toContain('FC PARIT RAJA')
        ->not->toContain('AIMAN')
        // A name that fits keeps the sample's size and place.
        ->toContain('font-size="50.00"')->toContain('y="147.50"');
});

test('a long name gets smaller and stays under the same top edge', function () {
    $svg = PlayerSheet::build(kitLayout(), player('Muhammad Firdaus Abdullah', '10', 'L'));
    preg_match('/font-size="([\d.]+)"[^>]*data-kit="name".*?y="([\d.]+)"/s', $svg, $found);
    $size = (float) $found[1];

    expect($size)->toBeLessThan(50.0)->toBeGreaterThan(15.0)
        // The baseline was 47.5 mm under the top at 50 mm letters.
        ->and((float) $found[2])->toEqualWithDelta(100 + 47.5 * $size / 50, 0.02);
});

test('a player without a name has none on the shirt', function () {
    expect(PlayerSheet::build(kitLayout(), player('', '1', 'L')))->not->toContain('data-kit="name"')->toContain('>1<');
});

test('a name cannot add anything to the print file but letters', function () {
    $svg = PlayerSheet::build(kitLayout(), player('</text><script>', '1', 'L'));

    expect($svg)->not->toContain('<script>')->not->toContain('<SCRIPT>')->toContain('&lt;/TEXT&gt;');
});

test('a design saved before the marks existed still works, through its own name and number', function () {
    $element = fn (string $name, string $text, int $top) => ['type' => 'text', 'panel' => 'back', 'units' => 'mm', 'name' => $name, 'text' => $text, 'y' => $top, 'width' => 400];
    $design = new Design(['elements' => [$element('Name', 'AIMAN', 100), $element('Number', '7', 200)]]);

    expect(PlayerSheet::build(kitLayout(marked: false), player('Danish', '10', 'L'), $design))
        ->toContain('>DANISH<')->toContain('>10<')->not->toContain('AIMAN');
});

test('a layout without a sample player says so', function () {
    PlayerSheet::build(kitLayout(marked: false), player('Danish', '10', 'L'));
})->throws(RuntimeException::class, 'no sample name or number');

test('the tailor downloads a real print file for one player', function () {
    $order = orderWithTeam([player('Aiman', '7', 'M'), player('Danish', '10', 'L')]);

    $response = $this->actingAs($this->tailor)->get(route('orders.players.ai', [$order, 0, 1]))->assertOk();

    expect(substr((string) $response->getContent(), 0, 5))->toBe('%PDF-')
        ->and($response->headers->get('Content-Disposition'))->toContain(strtolower($order->number).'-1-02-danish-10-l.ai');
});

test('the print file is made from that player and says whose it is', function () {
    $order = orderWithTeam([player('Aiman', '7', 'M'), player('Danish', '10', 'L')]);
    $seen = new ArrayObject;
    app()->bind(AiExport::class, fn () => new class($seen) extends AiExport
    {
        public function __construct(private ArrayObject $seen) {}

        public function build(string $svg, array $info = [], ?string $original = null): string
        {
            $this->seen->exchangeArray([$svg, implode(' | ', $info)]);

            return '%PDF-fake';
        }
    });

    $this->actingAs($this->tailor)->get(route('orders.players.ai', [$order, 0, 1]))->assertOk();

    expect($seen[0])->toContain('>DANISH<')->and($seen[1])->toBe("{$order->number} - Danish 10 | Numbers Shirt size L, player 2");
});

test('only the shop gets the print files, and only for players that exist', function () {
    $order = orderWithTeam([player('Aiman', '7', 'M')]);

    $this->actingAs($this->customer)->get(route('orders.players.ai', [$order, 0, 0]))->assertForbidden();
    $this->actingAs($this->tailor)->get(route('orders.players.ai', [$order, 0, 1]))->assertNotFound();
    $this->actingAs($this->tailor)->get(route('orders.players.ai', [$order, 1, 0]))->assertNotFound();
});

test('a change request on a team order changes the list, and the quantities follow once it is approved', function () {
    $order = orderWithTeam([player('Aiman', '7', 'M'), player('Danish', '10', 'M')]);
    $after = [player('Aiman', '7', 'L'), player('Danish', '10', 'M'), player('Haziq', '1', 'M')];

    $this->actingAs($this->customer)->post(route('orders.amendments.store', $order), ['items' => [['players' => $after]], 'reason' => 'Haziq joined'])->assertSessionHasNoErrors();

    $amendment = OrderAmendment::query()->sole();
    expect(TeamList::of($order->fresh()->items[0]))->toHaveCount(2);

    $this->actingAs($this->tailor)->get(route('order-tracking', $order))->assertInertia(fn ($page) => $page
        ->where('amendments.0.lines.0.playersBefore.0.size', 'M')
        ->where('amendments.0.lines.0.players.2.name', 'Haziq'));
    $this->post(route('amendments.approve', $amendment))->assertSessionHasNoErrors();

    $order = $order->fresh();
    expect(TeamList::of($order->items[0]))->toBe($after)
        ->and($order->total_quantity)->toBe(3)
        ->and($order->items[0]['sizes']['M'])->toBe(2)
        ->and($order->items[0]['sizes']['L'])->toBe(1);
});

test('fixing the spelling of a name is a change even though no quantity moves', function () {
    $order = orderWithTeam([player('Aimen', '7', 'M')]);

    $this->actingAs($this->customer)->post(route('orders.amendments.store', $order), ['items' => [['players' => [player('Aiman', '7', 'M')]]], 'reason' => 'Spelling'])->assertSessionHasNoErrors();

    expect(OrderAmendment::query()->count())->toBe(1);
});

test('the quantities of a team order cannot be changed without its list', function () {
    $order = orderWithTeam([player('Aiman', '7', 'M')]);

    $this->actingAs($this->customer)->post(route('orders.amendments.store', $order), ['items' => [['sizes' => ['M' => 9]]], 'reason' => 'More'])->assertSessionHasErrors('items');

    expect(OrderAmendment::query()->count())->toBe(0);
});

test('control characters never reach the list', function () {
    expect(TeamList::parse([['name' => "Ai\x07man\n B", 'number' => ' 7 ', 'size' => 'M']], ['M'], 'items'))
        ->toBe([player('Ai man B', '7', 'M')]);
});

// The same figures as fitLetters() gets in resources/js/lib/team-kit.test.ts, so preview and print agree.
test('letters are fitted exactly like the preview', function () {
    expect(PlayerSheet::fit('MUHAMMAD FIRDAUS ABDULLAH', 'Oswald', 50, 400, 3))->toEqualWithDelta(23.691, 0.005);
});
