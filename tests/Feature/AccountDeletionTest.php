<?php

use App\Models\AppNotification;
use App\Models\Message;
use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

function deleteAccount($test, User $user, string $password = 'password')
{
    return $test->actingAs($user)
        ->from(route('profile.edit'))
        ->delete(route('profile.destroy'), ['password' => $password]);
}

test('deleting a customer keeps their finished orders, payments and messages', function () {
    $customer = User::factory()->create(['name' => 'Aisyah Rahman', 'email' => 'aisyah@example.com']);
    $order = Order::factory()->forCustomer($customer)->create(['status' => 'completed']);
    $payment = Payment::factory()->create(['order_id' => (string) $order->id]);
    $message = Message::factory()->create(['order_id' => (string) $order->id, 'user_id' => (string) $customer->id]);
    $before = ['total' => $order->total_sen, 'orders' => Order::query()->count(), 'amount' => $payment->amount_sen];

    deleteAccount($this, $customer)->assertSessionHasNoErrors()->assertRedirect(route('home'));

    $this->assertGuest();
    expect(Order::query()->count())->toBe($before['orders'])
        ->and(Order::query()->find($order->id)->total_sen)->toBe($before['total'])
        ->and(Payment::query()->find($payment->id)->amount_sen)->toBe($before['amount'])
        ->and(Message::query()->find($message->id)->body)->toBe($message->body);
});

test('the deleted customer is kept as an anonymous record that nobody can sign in to', function () {
    $customer = User::factory()->create(['name' => 'Aisyah Rahman', 'email' => 'aisyah@example.com']);
    $customer->forceFill(['phone' => '0123456789', 'organisation' => 'Kelab Aisyah', 'address' => '1 Jalan Satu', 'remember_token' => 'abc'])->save();
    AppNotification::create(['user_id' => (string) $customer->id, 'type' => 'x', 'title' => 'Hi', 'body' => 'b']);
    DB::table('passkeys')->insert(['user_id' => (string) $customer->id, 'credential_id' => 'left-over']);

    deleteAccount($this, $customer)->assertSessionHasNoErrors();

    $kept = User::query()->findOrFail($customer->id);

    expect($kept->name)->toBe('Deleted customer')
        ->and($kept->email)->toBe('deleted+'.$customer->id.'@invalid')
        ->and($kept->deleted_at)->not->toBeNull()
        ->and($kept->phone)->toBeNull()
        ->and($kept->organisation)->toBeNull()
        ->and($kept->address)->toBeNull()
        ->and($kept->remember_token)->toBeNull()
        ->and($kept->role)->toBe('customer')
        ->and(Hash::check('password', $kept->password))->toBeFalse()
        ->and(AppNotification::query()->where('user_id', (string) $customer->id)->count())->toBe(0)
        ->and(DB::table('passkeys')->where('user_id', (string) $customer->id)->count())->toBe(0);

    // The old address is free again, and the old password no longer opens anything.
    $this->post(route('login'), ['email' => 'aisyah@example.com', 'password' => 'password'])->assertSessionHasErrors();
    $this->assertGuest();
    expect(User::factory()->make(['email' => 'aisyah@example.com'])->save())->toBeTrue();
});

test('the tailor still sees the order, with the customer shown as deleted', function () {
    $customer = User::factory()->create(['name' => 'Aisyah Rahman']);
    $order = Order::factory()->forCustomer($customer)->create(['status' => 'completed']);
    deleteAccount($this, $customer);
    auth()->logout();

    $this->actingAs(User::factory()->tailor()->create())
        ->get(route('all-orders'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('orders.0.id', (string) $order->id)->where('orders.0.customer', 'Deleted customer'));
});

test('an order that is still active blocks deletion', function (string $status) {
    $customer = User::factory()->create();
    Order::factory()->forCustomer($customer)->create(['status' => $status]);

    deleteAccount($this, $customer)
        ->assertSessionHasErrors('account')
        ->assertRedirect(route('profile.edit'));

    $kept = $customer->fresh();

    expect($kept->deleted_at)->toBeNull()
        ->and($kept->email)->toBe($customer->email)
        ->and(Order::query()->count())->toBe(1);
})->with(['pending', 'accepted', 'deposit_paid', 'in_production', 'quality_check', 'ready']);

test('orders that are finished do not block deletion', function (string $status) {
    $customer = User::factory()->create();
    Order::factory()->forCustomer($customer)->create(['status' => $status]);

    deleteAccount($this, $customer)->assertSessionHasNoErrors();

    expect($customer->fresh()->deleted_at)->not->toBeNull();
})->with(['completed', 'rejected']);

test('somebody else\'s active order does not block deletion', function () {
    $customer = User::factory()->create();
    Order::factory()->create(['status' => 'in_production']);

    deleteAccount($this, $customer)->assertSessionHasNoErrors();

    expect($customer->fresh()->deleted_at)->not->toBeNull();
});

test('the only tailor cannot delete themself, but one of two can', function () {
    $tailor = User::factory()->tailor()->create();

    deleteAccount($this, $tailor)->assertSessionHasErrors('account');
    expect($tailor->fresh()->deleted_at)->toBeNull()->and($tailor->fresh()->role)->toBe('tailor');

    $other = User::factory()->tailor()->create();
    deleteAccount($this, $tailor)->assertSessionHasNoErrors();

    $gone = $tailor->fresh();
    expect($gone->deleted_at)->not->toBeNull()
        ->and($gone->name)->toBe('Deleted tailor')
        ->and($gone->role)->toBe('customer')
        ->and($other->fresh()->role)->toBe('tailor');
});

test('a wrong password deletes nothing', function () {
    $customer = User::factory()->create();

    deleteAccount($this, $customer, 'wrong-password')->assertSessionHasErrors('password');

    expect($customer->fresh()->deleted_at)->toBeNull();
});

test('a session left open on another device is signed out once the account is deleted', function () {
    $customer = User::factory()->create();
    $customer->anonymise();

    $this->actingAs($customer->fresh())->get(route('dashboard'))->assertRedirect(route('login'));
    $this->assertGuest();
});
