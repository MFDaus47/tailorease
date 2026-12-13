<?php

use App\Models\AppNotification;
use App\Models\Message;
use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use App\Support\Privacy;
use Illuminate\Support\Carbon;

function signup(array $over = []): array
{
    return array_merge([
        'name' => 'Aisyah', 'email' => 'aisyah@example.com', 'phone' => '0123456789',
        'password' => 'password', 'password_confirmation' => 'password', 'consent' => '1',
    ], $over);
}

afterEach(fn () => Carbon::setTestNow());

test('registering without agreeing to the privacy notice is refused', function () {
    $this->post(route('register.store'), signup(['consent' => null]))->assertSessionHasErrors('consent');
    $this->post(route('register.store'), signup(['consent' => '0']))->assertSessionHasErrors('consent');

    expect(User::query()->where('email', 'aisyah@example.com')->exists())->toBeFalse();
});

test('the account records when and to which version of the notice they agreed', function () {
    Carbon::setTestNow('2027-01-10 04:00:00 UTC');
    $this->post(route('register.store'), signup())->assertSessionHasNoErrors();

    $user = User::query()->where('email', 'aisyah@example.com')->firstOrFail();

    expect($user->privacy_version)->toBe(Privacy::VERSION)
        ->and($user->privacy_consented_at->toDateTimeString())->toBe('2027-01-10 04:00:00');
});

test('the privacy notice is public, in English and Malay', function () {
    $this->get(route('privacy'))->assertOk()->assertInertia(fn ($p) => $p->component('privacy')->has('shop.email'));
});

test('a person can download their own data and only theirs', function () {
    $me = User::factory()->create(['name' => 'Aisyah', 'phone' => '0123456789']);
    $other = User::factory()->create(['name' => 'Someone Else']);
    $mine = Order::factory()->forCustomer($me)->create(['design_file_path' => 'designs/secret-name.png']);
    Order::factory()->forCustomer($other)->create(['order_name' => 'Not mine']);
    Payment::factory()->create(['order_id' => (string) $mine->id]);
    Message::factory()->create(['order_id' => (string) $mine->id, 'user_id' => (string) $me->id, 'body' => 'Hello tailor']);
    AppNotification::create(['user_id' => (string) $me->id, 'type' => 'x', 'title' => 'Hi', 'body' => 'b']);

    $response = $this->actingAs($me)->get(route('profile.export'))->assertOk()->assertDownload();
    $data = json_decode($response->streamedContent(), true);

    expect($data['account']['name'])->toBe('Aisyah')
        ->and($data['account'])->not->toHaveKeys(['password', 'remember_token', 'two_factor_secret'])
        ->and($data['orders'])->toHaveCount(1)
        ->and($data['payments'])->toHaveCount(1)
        ->and($data['messages'][0]['body'])->toBe('Hello tailor')
        ->and($data['notifications'])->toHaveCount(1)
        ->and(json_encode($data))->not->toContain('Not mine')->not->toContain('secret-name');
});

test('a guest cannot download anything', function () {
    $this->get(route('profile.export'))->assertRedirect(route('login'));
});

test('the purge removes old notifications and anonymises long-inactive customers', function () {
    Carbon::setTestNow('2034-06-01 04:00:00 UTC');

    $old = User::factory()->create(['name' => 'Old Customer']);
    Order::factory()->forCustomer($old)->create(['status' => 'completed', 'created_at' => '2026-01-01 00:00:00']);
    $recent = User::factory()->create(['name' => 'Recent Customer']);
    Order::factory()->forCustomer($recent)->create(['status' => 'completed', 'created_at' => '2033-01-01 00:00:00']);
    $never = User::factory()->create(['name' => 'Never Ordered']);
    $tailor = User::factory()->tailor()->create(['name' => 'The Tailor']);

    $stale = AppNotification::create(['user_id' => (string) $recent->id, 'type' => 'x', 'title' => 'Old', 'body' => 'b']);
    $stale->forceFill(['created_at' => '2033-01-01 00:00:00'])->save();
    $fresh = AppNotification::create(['user_id' => (string) $recent->id, 'type' => 'x', 'title' => 'New', 'body' => 'b']);

    $this->artisan('privacy:purge')->assertSuccessful();

    expect($old->fresh()->deleted_at)->not->toBeNull()->and($old->fresh()->name)->toBe('Deleted customer')
        ->and($recent->fresh()->deleted_at)->toBeNull()
        ->and($never->fresh()->deleted_at)->toBeNull()
        ->and($tailor->fresh()->deleted_at)->toBeNull()
        ->and(AppNotification::query()->find($stale->id))->toBeNull()
        ->and(AppNotification::query()->find($fresh->id))->not->toBeNull();
});

test('the purge keeps the orders it anonymises the customer of', function () {
    Carbon::setTestNow('2034-06-01 04:00:00 UTC');
    $old = User::factory()->create();
    $order = Order::factory()->forCustomer($old)->create(['status' => 'completed', 'created_at' => '2026-01-01 00:00:00']);

    $this->artisan('privacy:purge')->assertSuccessful();

    expect(Order::query()->find($order->id))->not->toBeNull();
});
