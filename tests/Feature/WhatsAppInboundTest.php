<?php

use App\Models\AppNotification;
use App\Models\Message;
use App\Models\Order;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

beforeEach(function () {
    config(['whatsapp.enabled' => true, 'whatsapp.webhook_secret' => 'sekret']);
    $this->tailor = User::factory()->tailor()->create();
    $this->customer = User::factory()->create(['phone' => '0123456789', 'whatsapp_notifications' => true]);
});

/** Posts what WAHA posts for an incoming message. */
function waHook(array $payload = [], array $top = [], string $token = 'sekret')
{
    return test()->postJson(route('whatsapp.webhook', ['token' => $token]), [
        'event' => 'message',
        'session' => 'default',
        'payload' => [
            'id' => 'false_60123456789@c.us_'.fake()->uuid(),
            'from' => '60123456789@c.us',
            'fromMe' => false,
            'hasMedia' => false,
            'body' => 'ok thanks',
            ...$payload,
        ],
        ...$top,
    ]);
}

function waMessages(): int
{
    return Message::query()->where('channel', 'whatsapp')->where('sender_role', 'customer')->count();
}

test('a call without the right token is refused and saves nothing', function (?string $token) {
    $order = Order::factory()->forCustomer($this->customer)->create();

    waHook(token: (string) $token)->assertForbidden();

    expect(waMessages())->toBe(0);
})->with(['wrong', '', null]);

test('with no secret configured the webhook is closed', function () {
    config(['whatsapp.webhook_secret' => '']);
    Order::factory()->forCustomer($this->customer)->create();

    waHook(token: '')->assertForbidden();
    expect(waMessages())->toBe(0);
});

test('a reply from the customer becomes a customer message and tells the tailors', function () {
    $order = Order::factory()->forCustomer($this->customer)->create();

    waHook(['id' => 'wa-1', 'body' => 'ok thanks'])->assertNoContent();

    $message = Message::query()->where('wa_id', 'wa-1')->first();
    expect($message)->not->toBeNull()
        ->and($message->order_id)->toBe((string) $order->id)
        ->and($message->user_id)->toBe((string) $this->customer->id)
        ->and($message->sender_role)->toBe('customer')
        ->and($message->channel)->toBe('whatsapp')
        ->and($message->body)->toBe('ok thanks');
    expect(AppNotification::query()->where('user_id', (string) $this->tailor->id)->where('type', 'message')->count())->toBe(1);
});

test('the number matches however it was stored', function (string $stored) {
    $this->customer->update(['phone' => $stored]);
    Order::factory()->forCustomer($this->customer)->create();

    waHook()->assertNoContent();

    expect(waMessages())->toBe(1);
})->with(['0123456789', '+60123456789', '60123456789']);

test('an unknown number is ignored', function () {
    Order::factory()->forCustomer($this->customer)->create();

    waHook(['from' => '60199999999@c.us'])->assertNoContent();

    expect(waMessages())->toBe(0);
});

test('two customers sharing the number are never guessed between', function () {
    $other = User::factory()->create(['phone' => '+60123456789', 'whatsapp_notifications' => true]);
    Order::factory()->forCustomer($this->customer)->create();
    Order::factory()->forCustomer($other)->create();

    waHook()->assertNoContent();

    expect(waMessages())->toBe(0);
});

test('the same delivery twice makes one message and one notification', function () {
    Order::factory()->forCustomer($this->customer)->create();

    waHook(['id' => 'wa-dup'])->assertNoContent();
    waHook(['id' => 'wa-dup'])->assertNoContent();

    expect(waMessages())->toBe(1)
        ->and(AppNotification::query()->where('user_id', (string) $this->tailor->id)->count())->toBe(1);
});

test('our own messages, groups, other events and unopted customers are ignored', function () {
    Order::factory()->forCustomer($this->customer)->create();

    waHook(['fromMe' => true])->assertNoContent();
    waHook(['from' => '120363@g.us'])->assertNoContent();
    waHook([], ['event' => 'message.ack'])->assertNoContent();
    expect(waMessages())->toBe(0);

    $this->customer->update(['whatsapp_notifications' => false]);
    waHook()->assertNoContent();
    expect(waMessages())->toBe(0);

    $this->customer->forceFill(['whatsapp_notifications' => true, 'disabled_at' => now()])->save();
    waHook()->assertNoContent();
    expect(waMessages())->toBe(0);
});

test('a bare attachment is noted and a long text is cut', function () {
    Order::factory()->forCustomer($this->customer)->create();

    waHook(['id' => 'wa-media', 'body' => '', 'hasMedia' => true])->assertNoContent();
    waHook(['id' => 'wa-long', 'body' => str_repeat('a', 2500)])->assertNoContent();

    expect(Message::query()->where('wa_id', 'wa-media')->value('body'))->toBe('[Attachment sent on WhatsApp]')
        ->and(strlen((string) Message::query()->where('wa_id', 'wa-long')->value('body')))->toBe(2000);
});

test('an empty text with no attachment is ignored', function () {
    Order::factory()->forCustomer($this->customer)->create();

    waHook(['body' => '   '])->assertNoContent();

    expect(waMessages())->toBe(0);
});

test('the reply goes to the order the tailor last wrote on, over a newer one', function () {
    $older = Order::factory()->forCustomer($this->customer)->create(['created_at' => now()->subDays(3)]);
    $newer = Order::factory()->forCustomer($this->customer)->create(['created_at' => now()->subDay()]);
    Message::create(['order_id' => (string) $older->id, 'user_id' => (string) $this->tailor->id, 'body' => 'Hi', 'sender_role' => 'tailor']);

    waHook(['id' => 'wa-pick'])->assertNoContent();

    expect(Message::query()->where('wa_id', 'wa-pick')->value('order_id'))->toBe((string) $older->id);
});

test('with no earlier chat the reply goes to the latest unfinished order', function () {
    Order::factory()->forCustomer($this->customer)->create(['created_at' => now()->subDays(5)]);
    $open = Order::factory()->forCustomer($this->customer)->create(['created_at' => now()->subDays(2)]);
    Order::factory()->forCustomer($this->customer)->create(['created_at' => now()->subDay(), 'status' => 'completed']);
    Order::factory()->forCustomer($this->customer)->create(['created_at' => now(), 'status' => 'cancelled']);

    waHook(['id' => 'wa-open'])->assertNoContent();

    expect(Message::query()->where('wa_id', 'wa-open')->value('order_id'))->toBe((string) $open->id);
});

test('a customer with no unfinished order gets no message saved', function () {
    Order::factory()->forCustomer($this->customer)->create(['status' => 'completed']);

    waHook()->assertNoContent();

    expect(waMessages())->toBe(0);
});

test('the order page marks which messages came through WhatsApp', function () {
    $order = Order::factory()->forCustomer($this->customer)->create();
    Message::create(['order_id' => (string) $order->id, 'user_id' => (string) $this->customer->id, 'body' => 'From the phone', 'sender_role' => 'customer', 'channel' => 'whatsapp']);
    $this->travel(1)->minutes();
    Message::create(['order_id' => (string) $order->id, 'user_id' => (string) $this->customer->id, 'body' => 'From the site', 'sender_role' => 'customer']);

    $this->actingAs($this->tailor)->get(route('order-tracking', $order))
        ->assertInertia(fn ($page) => $page
            ->where('messages.0.via', 'whatsapp')
            ->where('messages.1.via', 'web'));
});

/* ---- senders WhatsApp hides behind an @lid id ---- */

test('a reply from an @lid sender is placed using the phone number the payload carries', function () {
    $order = Order::factory()->forCustomer($this->customer)->create();

    waHook(['id' => 'wa-lid-1', 'from' => '228905499766954@lid', '_data' => ['key' => ['remoteJidAlt' => '60123456789@s.whatsapp.net']]])->assertNoContent();

    expect(Message::query()->where('wa_id', 'wa-lid-1')->value('order_id'))->toBe((string) $order->id);
});

test('an @lid sender with no number in the payload is looked up at the gateway', function () {
    Http::fake(['waha:3000/api/default/lids/*' => Http::response(['lid' => '111@lid', 'pn' => '60123456789@c.us'])]);
    $order = Order::factory()->forCustomer($this->customer)->create();

    waHook(['id' => 'wa-lid-2', 'from' => '111@lid'])->assertNoContent();
    waHook(['id' => 'wa-lid-3', 'from' => '111@lid'])->assertNoContent();

    expect(Message::query()->whereIn('wa_id', ['wa-lid-2', 'wa-lid-3'])->count())->toBe(2);
    // The answer is remembered, so the gateway is asked once.
    Http::assertSentCount(1);
});

test('an @lid sender nobody can place is dropped, and the log shows the shape of the key', function () {
    Http::fake(['waha:3000/api/default/lids/*' => Http::response(['lid' => '111@lid', 'pn' => null])]);
    Order::factory()->forCustomer($this->customer)->create();
    Log::spy();

    waHook(['id' => 'wa-lid-4', 'from' => '222@lid', '_data' => ['key' => ['id' => 'ABC', 'remoteJid' => '222@lid']]])->assertNoContent();

    expect(waMessages())->toBe(0);
    Log::shouldHaveReceived('info')->withArgs(fn (string $message, array $context) => $message === 'whatsapp.inbound_dropped'
        && $context['reason'] === 'lid_unresolved'
        && $context['key']['remoteJid'] === '@lid');
});

/* ---- @lid senders the gateway cannot map to a number: pair by who we just wrote to ---- */

function waWroteTo(User $customer, ?Order $order = null, ?DateTimeInterface $at = null): Order
{
    $order ??= Order::factory()->forCustomer($customer)->create();
    $message = Message::create(['order_id' => (string) $order->id, 'user_id' => (string) test()->tailor->id, 'body' => 'Hi', 'sender_role' => 'tailor', 'channel' => 'whatsapp']);

    if ($at) {
        $message->forceFill(['created_at' => $at])->save();
    }

    return $order;
}

function waLidReply(string $id, string $lid = '150890858184952@lid')
{
    // The gateway knows nothing about this sender, as in the real log.
    Http::fake(['waha:3000/api/default/lids/*' => Http::response(['lid' => $lid, 'pn' => null])]);

    return waHook(['id' => $id, 'from' => $lid, '_data' => ['key' => ['remoteJid' => $lid, 'addressingMode' => 'lid']]]);
}

test('a hidden sender is paired with the one customer the shop just wrote to, and stays paired', function () {
    $order = waWroteTo($this->customer);

    waLidReply('wa-pair-1')->assertNoContent();
    expect(Message::query()->where('wa_id', 'wa-pair-1')->value('order_id'))->toBe((string) $order->id);

    // Days later, with nothing recent to go on, the same sender is still known.
    $this->travel(3)->days();
    waLidReply('wa-pair-2')->assertNoContent();
    expect(Message::query()->where('wa_id', 'wa-pair-2')->value('user_id'))->toBe((string) $this->customer->id);
});

test('a hidden sender is not guessed when two customers were written to', function () {
    $other = User::factory()->create(['phone' => '0198765432', 'whatsapp_notifications' => true]);
    waWroteTo($this->customer);
    waWroteTo($other);

    waLidReply('wa-amb-1')->assertNoContent();

    expect(waMessages())->toBe(0);
});

test('a hidden sender is not paired when the shop wrote more than a day ago', function () {
    waWroteTo($this->customer, at: now()->subHours(25));

    waLidReply('wa-old-1')->assertNoContent();

    expect(waMessages())->toBe(0);
});

test('a hidden sender is not paired with a customer who opted out meanwhile', function () {
    waWroteTo($this->customer);
    $this->customer->update(['whatsapp_notifications' => false]);

    waLidReply('wa-out-1')->assertNoContent();

    expect(waMessages())->toBe(0);
});
