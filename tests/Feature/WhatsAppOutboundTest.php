<?php

use App\Jobs\EmailAfterNoReply;
use App\Jobs\SendWhatsAppMessage;
use App\Jobs\SendWhatsAppToTailors;
use App\Models\AppNotification;
use App\Models\Message;
use App\Models\Order;
use App\Models\User;
use App\Notifications\OrderUpdate;
use App\Support\Phone;
use App\Support\WhatsApp;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;

beforeEach(function () {
    config([
        'whatsapp.enabled' => true,
        'whatsapp.url' => 'http://waha:3000',
        'whatsapp.api_key' => 'key-1',
        'whatsapp.session' => 'default',
    ]);
});

test('a Malaysian mobile number becomes a WhatsApp chat id', function (?string $typed, ?string $expected) {
    expect(Phone::whatsappId(Phone::normalise($typed)))->toBe($expected);
})->with([
    ['0123456789', '60123456789@c.us'],
    ['+60123456789', '60123456789@c.us'],
    ['60123456789', '60123456789@c.us'],
    ['012-345 6789', '60123456789@c.us'],
    ['01112345678', '601112345678@c.us'],
    ['12345', null],
    [null, null],
]);

test('lastDigits keeps the end of a number whatever the prefix', function () {
    expect(Phone::lastDigits('+60123456789'))->toBe('123456789')
        ->and(Phone::lastDigits('0123456789'))->toBe('123456789')
        ->and(Phone::lastDigits('60123456789@c.us'))->toBe('123456789')
        ->and(Phone::lastDigits('12'))->toBeNull()
        ->and(Phone::lastDigits(null))->toBeNull();
});

test('send posts the text to the gateway and says whether it worked', function () {
    Http::fake(['waha:3000/*' => Http::response(['id' => 'x'], 201)]);

    expect(WhatsApp::send('60123456789@c.us', 'Hello'))->toBeTrue();

    Http::assertSent(fn ($request) => $request->url() === 'http://waha:3000/api/sendText'
        && $request->hasHeader('X-Api-Key', 'key-1')
        && $request['session'] === 'default'
        && $request['chatId'] === '60123456789@c.us'
        && $request['text'] === 'Hello');
});

test('send never throws when the gateway is down or answers with an error', function () {
    Http::fake(['waha:3000/*' => Http::response('boom', 500)]);
    expect(WhatsApp::send('60123456789@c.us', 'Hello'))->toBeFalse();

    Http::fake(fn () => throw new ConnectionException('refused'));
    expect(WhatsApp::send('60123456789@c.us', 'Hello'))->toBeFalse();
});

test('send does nothing while the bridge is switched off', function () {
    config(['whatsapp.enabled' => false]);
    Http::fake();

    expect(WhatsApp::send('60123456789@c.us', 'Hello'))->toBeFalse();
    Http::assertNothingSent();
});

test('only an opted-in, reachable customer is eligible', function () {
    $ok = User::factory()->create(['phone' => '0123456789', 'whatsapp_notifications' => true]);
    expect(WhatsApp::eligible($ok))->toBeTrue();

    expect(WhatsApp::eligible(User::factory()->create(['phone' => '0123456789'])))->toBeFalse();
    expect(WhatsApp::eligible(User::factory()->create(['phone' => '0123456789', 'whatsapp_notifications' => false])))->toBeFalse();
    expect(WhatsApp::eligible(User::factory()->create(['phone' => '999', 'whatsapp_notifications' => true])))->toBeFalse();
    expect(WhatsApp::eligible(User::factory()->create(['phone' => '0123456789', 'whatsapp_notifications' => true, 'disabled_at' => now()])))->toBeFalse();
    expect(WhatsApp::eligible(User::factory()->create(['phone' => '0123456789', 'whatsapp_notifications' => true, 'deleted_at' => now()])))->toBeFalse();

    config(['whatsapp.enabled' => false]);
    expect(WhatsApp::eligible($ok))->toBeFalse();
});

/* ---- sending a tailor's message ---- */

function waSetup(bool $optedIn = true): array
{
    $tailor = User::factory()->tailor()->create();
    $customer = User::factory()->create(['phone' => '0123456789', 'whatsapp_notifications' => $optedIn ? true : null]);
    $order = Order::factory()->forCustomer($customer)->create();

    return [$tailor, $customer, $order];
}

function waMailed(User $user): int
{
    return Notification::sent($user, OrderUpdate::class)->count();
}

test('a tailor message to an opted-in customer sends WhatsApp right after the response and holds the email back', function () {
    Bus::fake();
    Notification::fake();
    [$tailor, $customer, $order] = waSetup();

    $this->actingAs($tailor)->post(route('orders.messages.store', $order), ['body' => 'Your shirt is ready'])->assertRedirect();

    // Not through the queue: a stuck or sleeping worker must not delay the message.
    Bus::assertDispatchedAfterResponse(SendWhatsAppMessage::class, 1);
    expect(waMailed($customer))->toBe(0)
        ->and(AppNotification::query()->where('user_id', (string) $customer->id)->count())->toBe(1)
        ->and(Message::query()->where('order_id', (string) $order->id)->count())->toBe(1);
});

test('a customer who is not opted in is emailed as before and nothing is dispatched', function () {
    Bus::fake();
    Notification::fake();
    [$tailor, $customer, $order] = waSetup(optedIn: false);

    $this->actingAs($tailor)->post(route('orders.messages.store', $order), ['body' => 'Hi'])->assertRedirect();

    Bus::assertNothingDispatched();
    expect(waMailed($customer))->toBe(1);
});

test('a customer message goes to the tailors, not to the customer', function () {
    config(['whatsapp.tailor_number' => '0176145361']);
    Bus::fake();
    Notification::fake();
    [, $customer, $order] = waSetup();

    $this->actingAs($customer)->post(route('orders.messages.store', $order), ['body' => 'Hi'])->assertRedirect();

    Bus::assertDispatchedAfterResponse(SendWhatsAppToTailors::class, 1);
    Bus::assertNotDispatchedAfterResponse(SendWhatsAppMessage::class);
});

test('a customer message sends nothing to WhatsApp while the bridge is off', function () {
    Bus::fake();
    Notification::fake();
    config(['whatsapp.enabled' => false]);
    [, $customer, $order] = waSetup();

    $this->actingAs($customer)->post(route('orders.messages.store', $order), ['body' => 'Hi'])->assertRedirect();

    Bus::assertNothingDispatched();
});

test('a customer message goes to the shop number whichever tailor account exists', function () {
    Http::fake(['*/api/sendText' => Http::response(['id' => 'x'], 201)]);
    config(['whatsapp.tailor_number' => '0176145361']);
    $customer = User::factory()->create();
    $order = Order::factory()->forCustomer($customer)->create();
    User::factory()->tailor()->create(['phone' => '0120000009']);
    $message = Message::create(['order_id' => (string) $order->id, 'user_id' => (string) $customer->id, 'body' => 'Is it ready?', 'sender_role' => 'customer']);

    (new SendWhatsAppToTailors((string) $message->id))->handle();

    Http::assertSentCount(1);
    Http::assertSent(fn ($r) => $r['chatId'] === '60176145361@c.us' && $r['text'] === "Tailor-Ease, order {$order->number}: customer wrote: Is it ready?");
});

test('no shop number set means nothing is dispatched', function () {
    Bus::fake();
    Notification::fake();
    config(['whatsapp.tailor_number' => '']);
    [, $customer, $order] = waSetup();

    $this->actingAs($customer)->post(route('orders.messages.store', $order), ['body' => 'Hi'])->assertRedirect();

    Bus::assertNothingDispatched();
});

test('the job sends the order number and text, then schedules the email for later', function () {
    Queue::fake();
    Notification::fake();
    Http::fake(['waha:3000/*' => Http::response([], 201)]);
    config(['whatsapp.email_fallback_minutes' => 120]);
    [$tailor, $customer, $order] = waSetup();
    $message = Message::create(['order_id' => (string) $order->id, 'user_id' => (string) $tailor->id, 'body' => 'Ready!', 'sender_role' => 'tailor']);

    (new SendWhatsAppMessage((string) $message->id))->handle();

    Http::assertSent(fn ($request) => $request['chatId'] === '60123456789@c.us'
        && $request['text'] === "Tailor-Ease, order {$order->number}: Ready!");
    Queue::assertPushed(EmailAfterNoReply::class, fn (EmailAfterNoReply $job) => $job->delay !== null
        && abs(Carbon::parse($job->delay)->getTimestamp() - now()->addMinutes(120)->getTimestamp()) < 10);
    expect(waMailed($customer))->toBe(0);
});

test('a dead gateway still saves the message and emails the customer at once', function () {
    Notification::fake();
    Http::fake(['waha:3000/*' => Http::response('boom', 500)]);
    [$tailor, $customer, $order] = waSetup();

    $this->actingAs($tailor)->post(route('orders.messages.store', $order), ['body' => 'Hi'])->assertRedirect()->assertSessionHasNoErrors();

    expect(Message::query()->where('order_id', (string) $order->id)->count())->toBe(1)
        ->and(waMailed($customer))->toBe(1);
});

test('opting out after the job was queued sends nothing to WhatsApp and emails instead', function () {
    Notification::fake();
    Http::fake();
    [$tailor, $customer, $order] = waSetup();
    $message = Message::create(['order_id' => (string) $order->id, 'user_id' => (string) $tailor->id, 'body' => 'Hi', 'sender_role' => 'tailor']);
    $customer->update(['whatsapp_notifications' => false]);

    (new SendWhatsAppMessage((string) $message->id))->handle();

    Http::assertNothingSent();
    expect(waMailed($customer))->toBe(1);
});

test('the later email goes only if the customer has not written since', function () {
    Notification::fake();
    [$tailor, $customer, $order] = waSetup();
    $message = Message::create(['order_id' => (string) $order->id, 'user_id' => (string) $tailor->id, 'body' => 'Hi', 'sender_role' => 'tailor']);

    $this->travel(30)->minutes();
    (new EmailAfterNoReply((string) $message->id))->handle();
    expect(waMailed($customer))->toBe(1);

    Message::create(['order_id' => (string) $order->id, 'user_id' => (string) $customer->id, 'body' => 'Thanks', 'sender_role' => 'customer']);
    $this->travel(30)->minutes();
    (new EmailAfterNoReply((string) $message->id))->handle();
    expect(waMailed($customer))->toBe(1);
});

test('the jobs shrug off a message or order that is gone', function () {
    (new SendWhatsAppMessage('000000000000000000000000'))->handle();
    (new EmailAfterNoReply('000000000000000000000000'))->handle();

    expect(true)->toBeTrue();
});

test('ineligibleReason names the first thing that stops a customer being messaged', function () {
    $ok = ['phone' => '0123456789', 'whatsapp_notifications' => true];

    expect(WhatsApp::ineligibleReason(User::factory()->create($ok)))->toBeNull()
        ->and(WhatsApp::ineligibleReason(User::factory()->create([...$ok, 'whatsapp_notifications' => null])))->toBe('not_opted_in')
        ->and(WhatsApp::ineligibleReason(User::factory()->create([...$ok, 'phone' => '999'])))->toBe('bad_phone')
        ->and(WhatsApp::ineligibleReason(User::factory()->create([...$ok, 'disabled_at' => now()])))->toBe('account_inactive');

    config(['whatsapp.enabled' => false]);
    expect(WhatsApp::ineligibleReason(User::factory()->create($ok)))->toBe('bridge_off');
});

test('the log says which number was used, never the whole number or the text', function () {
    Http::fake(['waha:3000/*' => Http::response(['id' => 'x'], 201)]);
    Log::spy();

    WhatsApp::send('60123456789@c.us', 'a private sentence');

    Log::shouldHaveReceived('info')->withArgs(fn (string $message, array $context) => $message === 'whatsapp.send'
        && $context['to'] === '…6789'
        && $context['status'] === 201
        && ! str_contains(json_encode($context), 'private')
        && ! str_contains(json_encode($context), '60123456789'));
});

test('a message that went out on WhatsApp is marked as such, one that did not is left alone', function () {
    Queue::fake();
    Notification::fake();
    // First call succeeds, the second fails.
    Http::fake(['waha:3000/*' => Http::sequence()->push([], 201)->push('boom', 500)]);
    [$tailor, $customer, $order] = waSetup();
    $sent = Message::create(['order_id' => (string) $order->id, 'user_id' => (string) $tailor->id, 'body' => 'Sent', 'sender_role' => 'tailor']);

    (new SendWhatsAppMessage((string) $sent->id))->handle();
    expect($sent->fresh()->channel)->toBe('whatsapp');

    $failed = Message::create(['order_id' => (string) $order->id, 'user_id' => (string) $tailor->id, 'body' => 'Failed', 'sender_role' => 'tailor']);

    (new SendWhatsAppMessage((string) $failed->id))->handle();
    expect($failed->fresh()->channel)->toBeNull();
});
