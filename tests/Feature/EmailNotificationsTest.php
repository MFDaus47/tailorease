<?php

use App\Models\AppNotification;
use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use App\Notifications\OrderUpdate;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Support\Facades\Notification;

beforeEach(function () {
    Notification::fake();
    $this->tailor = User::factory()->tailor()->create();
    $this->customer = User::factory()->create();
});

function sentTo(User $user): int
{
    return Notification::sent($user, OrderUpdate::class)->count();
}

test('a new order mails the tailor, and the customer is not mailed about their own action', function () {
    $this->actingAs($this->customer)->post(route('orders.store'), stringyOrderPayload(numbersProduct()))->assertSessionHasNoErrors();

    expect(sentTo($this->tailor))->toBe(1)->and(sentTo($this->customer))->toBe(0);
    expect(AppNotification::query()->where('user_id', (string) $this->customer->id)->count())->toBe(1);
});

test('accepting and rejecting mail the customer once each', function () {
    $accepted = Order::factory()->forCustomer($this->customer)->create();
    $this->actingAs($this->tailor)->post(route('incoming.accept', $accepted));
    expect(sentTo($this->customer))->toBe(1);

    $rejected = Order::factory()->forCustomer($this->customer)->create();
    $this->actingAs($this->tailor)->post(route('incoming.reject', $rejected), ['reason' => 'No fabric']);
    expect(sentTo($this->customer))->toBe(2);
});

test('ready and completed mail the customer, the steps in between do not', function () {
    $order = Order::factory()->forCustomer($this->customer)->depositPaid()->create();
    Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => (int) $order->total_sen]);

    foreach (['in_production', 'quality_check'] as $status) {
        $this->actingAs($this->tailor)->post(route('all-orders.update-status', $order), ['status' => $status]);
    }
    expect(sentTo($this->customer))->toBe(0);
    expect(AppNotification::query()->where('user_id', (string) $this->customer->id)->count())->toBe(2);

    $this->actingAs($this->tailor)->post(route('all-orders.update-status', $order), ['status' => 'ready']);
    expect(sentTo($this->customer))->toBe(1);

    $this->actingAs($this->tailor)->post(route('all-orders.update-status', $order), ['status' => 'completed']);
    expect(sentTo($this->customer))->toBe(2);
});

test('verifying and rejecting a payment mail the customer', function () {
    $order = Order::factory()->forCustomer($this->customer)->accepted()->create();
    $payment = Payment::factory()->pending()->create(['order_id' => (string) $order->id, 'submitted_by' => (string) $this->customer->id]);
    $this->actingAs($this->tailor)->post(route('payments.verify', $payment));
    expect(sentTo($this->customer))->toBe(1);

    $other = Order::factory()->forCustomer($this->customer)->accepted()->create();
    $second = Payment::factory()->pending()->create(['order_id' => (string) $other->id]);
    $this->actingAs($this->tailor)->post(route('payments.reject', $second), ['reason' => 'Not received']);
    expect(sentTo($this->customer))->toBe(2);
});

test('a cash payment the tailor records mails the customer', function () {
    $order = Order::factory()->forCustomer($this->customer)->accepted()->create();
    $this->actingAs($this->tailor)->post(route('payments.record', $order), ['kind' => 'deposit'])->assertSessionHasNoErrors();
    expect(sentTo($this->customer))->toBe(1);
});

test('cancelling mails the other side', function () {
    $mine = Order::factory()->forCustomer($this->customer)->create();
    $this->actingAs($this->customer)->post(route('orders.cancel', $mine), ['reason' => 'Changed my mind']);
    expect(sentTo($this->tailor))->toBe(1);

    $theirs = Order::factory()->forCustomer($this->customer)->create();
    $this->actingAs($this->tailor)->post(route('orders.cancel', $theirs), ['reason' => 'No fabric']);
    expect(sentTo($this->customer))->toBe(1);
});

test('messages mail the other side, at most once every 15 minutes per order', function () {
    $order = Order::factory()->forCustomer($this->customer)->create();
    $post = fn (User $by, string $text) => $this->actingAs($by)->post(route('orders.messages.store', $order), ['body' => $text]);

    $post($this->tailor, 'First');
    $post($this->tailor, 'Second');
    $post($this->tailor, 'Third');
    expect(sentTo($this->customer))->toBe(1);
    expect(AppNotification::query()->where('user_id', (string) $this->customer->id)->count())->toBe(3);

    $post($this->customer, 'Reply');
    expect(sentTo($this->tailor))->toBe(1);

    $elsewhere = Order::factory()->forCustomer($this->customer)->create();
    $this->actingAs($this->tailor)->post(route('orders.messages.store', $elsewhere), ['body' => 'Different order']);
    expect(sentTo($this->customer))->toBe(2);

    $this->travel(16)->minutes();
    $post($this->tailor, 'Later');
    expect(sentTo($this->customer))->toBe(3);
});

test('opting out stops the mail and keeps the in-app notification', function () {
    $this->customer->update(['email_notifications' => false]);
    $order = Order::factory()->forCustomer($this->customer)->create();

    $this->actingAs($this->tailor)->post(route('incoming.accept', $order));

    expect(sentTo($this->customer))->toBe(0);
    expect(AppNotification::query()->where('user_id', (string) $this->customer->id)->count())->toBe(1);
});

test('the opt-out is on the profile page', function () {
    $user = User::factory()->create();
    $save = fn (array $extra) => $this->actingAs($user)->patch(route('profile.update'), ['name' => $user->name, 'email' => $user->email, 'phone' => $user->phone, ...$extra]);

    $this->actingAs($user)->get(route('profile.edit'))->assertOk();
    expect($user->fresh()->email_notifications)->not->toBeFalse();

    $save(['email_notifications' => '0'])->assertSessionHasNoErrors();
    expect($user->fresh()->email_notifications)->toBeFalse();

    $save(['email_notifications' => '1']);
    expect($user->fresh()->email_notifications)->toBeTrue();

    $save([]);
    expect($user->fresh()->email_notifications)->toBeTrue();
});

test('no mail goes to a deleted account', function () {
    $gone = User::factory()->create();
    $order = Order::factory()->forCustomer($gone)->create();
    $gone->anonymise();

    $this->actingAs($this->tailor)->post(route('incoming.accept', $order));

    expect(sentTo($gone))->toBe(0);
});

test('the mail is queued and says what happened, in the shop\'s name, with a link to the order', function () {
    $order = Order::factory()->forCustomer($this->customer)->create();
    $this->actingAs($this->tailor)->post(route('incoming.accept', $order));

    Notification::assertSentTo($this->customer, OrderUpdate::class, function (OrderUpdate $notification) use ($order) {
        $mail = $notification->toMail($this->customer);

        return $notification instanceof ShouldQueue
            && $notification->via($this->customer) === ['mail']
            && str_contains($mail->subject, 'Tailor-Ease')
            && str_contains($mail->subject, 'Order accepted')
            && str_contains(implode(' ', $mail->introLines), 'accepted')
            && $mail->actionUrl === route('order-tracking', $order->id);
    });
});
