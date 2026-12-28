<?php

use App\Models\AppNotification;
use App\Models\User;
use App\Support\Notifier;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Support\Facades\Notification;

beforeEach(function () {
    $this->tailor = User::factory()->tailor()->create(['name' => 'Siti Tailor']);
});

test('only a tailor can see the users', function () {
    $this->get(route('users.index'))->assertRedirect(route('login'));
    $this->actingAs(User::factory()->create())->get(route('users.index'))->assertForbidden();
    $this->actingAs($this->tailor)->get(route('users.index'))->assertOk()->assertInertia(fn ($p) => $p->component('Users'));
});

test('users can be searched, filtered by role and by verification, and are paged', function () {
    User::factory()->create(['name' => 'Ali Hassan', 'email' => 'ali@example.test']);
    User::factory()->unverified()->create(['name' => 'Bella Wong']);
    User::factory()->count(27)->create();
    $names = fn (array $q) => collect($this->actingAs($this->tailor)->get(route('users.index', $q))->viewData('page')['props']['users'])->pluck('name')->all();

    expect($names(['search' => 'ali@example.test']))->toBe(['Ali Hassan'])
        ->and($names(['search' => 'wong']))->toBe(['Bella Wong'])
        ->and($names(['role' => 'tailor']))->toBe(['Siti Tailor'])
        ->and($names(['verified' => 'no']))->toBe(['Bella Wong'])
        ->and($names(['search' => '.*']))->toBe([]);

    $this->actingAs($this->tailor)->get(route('users.index'))->assertInertia(fn ($p) => $p
        ->has('users', 25)->where('pagination.total', 30)->where('pagination.lastPage', 2));
});

test('a deleted account is not listed', function () {
    $gone = User::factory()->create(['name' => 'Gone Person']);
    $gone->anonymise();

    $this->actingAs($this->tailor)->get(route('users.index'))->assertInertia(fn ($p) => $p
        ->where('users', fn ($users) => collect($users)->pluck('name')->doesntContain('Deleted customer')));
});

test('a tailor can make a customer a tailor, and back', function () {
    $customer = User::factory()->create();

    $this->actingAs($this->tailor)->post(route('users.role', $customer), ['role' => 'tailor'])->assertRedirect();
    expect($customer->fresh()->role)->toBe('tailor');

    $this->actingAs($this->tailor)->post(route('users.role', $customer), ['role' => 'customer'])->assertRedirect();
    expect($customer->fresh()->role)->toBe('customer');
});

test('no other role can be given', function () {
    $customer = User::factory()->create();

    $this->actingAs($this->tailor)->post(route('users.role', $customer), ['role' => 'admin'])->assertSessionHasErrors('role');
    expect($customer->fresh()->role)->toBe('customer');
});

test('a customer cannot change anyone\'s role', function () {
    $customer = User::factory()->create();
    $other = User::factory()->create();

    $this->actingAs($customer)->post(route('users.role', $other), ['role' => 'tailor'])->assertForbidden();
    $this->actingAs($customer)->post(route('users.role', $customer), ['role' => 'tailor'])->assertForbidden();
    expect($customer->fresh()->role)->toBe('customer');
});

test('the last tailor cannot be demoted, and nobody can demote themselves', function () {
    $this->actingAs($this->tailor)->post(route('users.role', $this->tailor), ['role' => 'customer'])
        ->assertRedirect()->assertInertiaFlash('toast.type', 'error');
    expect($this->tailor->fresh()->role)->toBe('tailor');

    $second = User::factory()->tailor()->create();
    $this->actingAs($this->tailor)->post(route('users.role', $second), ['role' => 'customer'])->assertRedirect();
    expect($second->fresh()->role)->toBe('customer');

    // Siti is the only tailor again, and a disabled one does not count as a second.
    $disabled = User::factory()->tailor()->create(['disabled_at' => now()]);
    $this->actingAs($this->tailor)->post(route('users.role', $disabled), ['role' => 'customer'])->assertRedirect();
    expect($disabled->fresh()->role)->toBe('customer');
});

test('a disabled user cannot sign in, and a message says so', function () {
    $customer = User::factory()->create(['email' => 'blocked@example.test', 'password' => 'secret-pass-1']);
    $this->actingAs($this->tailor)->post(route('users.disable', $customer))->assertRedirect();
    expect($customer->fresh()->disabled_at)->not->toBeNull();
    auth()->logout();

    $this->post(route('login.store'), ['email' => 'blocked@example.test', 'password' => 'secret-pass-1'])
        ->assertSessionHasErrors(['email' => 'This account has been disabled. Please contact the shop.']);
    $this->assertGuest();
});

test('a wrong password for a disabled user does not reveal that it is disabled', function () {
    User::factory()->create(['email' => 'blocked2@example.test', 'password' => 'secret-pass-1', 'disabled_at' => now()]);

    $this->post(route('login.store'), ['email' => 'blocked2@example.test', 'password' => 'wrong'])
        ->assertSessionHasErrors('email');
    expect(session('errors')->first('email'))->not->toContain('disabled');
});

test('a session that is already open is signed out when the account is disabled', function () {
    $customer = User::factory()->create();
    $this->actingAs($customer);
    $customer->forceFill(['disabled_at' => now()])->save();

    $this->get(route('catalog'))->assertRedirect(route('login'));
    $this->assertGuest();
});

test('a disabled user can be enabled again and signs in', function () {
    $customer = User::factory()->create(['email' => 'back@example.test', 'password' => 'secret-pass-1', 'disabled_at' => now()]);
    $this->actingAs($this->tailor)->post(route('users.enable', $customer))->assertRedirect();
    auth()->logout();

    $this->post(route('login.store'), ['email' => 'back@example.test', 'password' => 'secret-pass-1'])->assertSessionHasNoErrors();
    $this->assertAuthenticated();
});

test('the last active tailor and yourself cannot be disabled', function () {
    $this->actingAs($this->tailor)->post(route('users.disable', $this->tailor))->assertRedirect()->assertInertiaFlash('toast.type', 'error');
    expect($this->tailor->fresh()->disabled_at)->toBeNull();

    // A disabled tailor does not count, so the one left active is the last.
    $other = User::factory()->tailor()->create(['disabled_at' => now()]);
    $third = User::factory()->tailor()->create();
    $this->actingAs($third)->post(route('users.disable', $this->tailor))->assertRedirect();
    expect($this->tailor->fresh()->disabled_at)->not->toBeNull();
    $this->actingAs($third)->post(route('users.disable', $third))->assertRedirect()->assertInertiaFlash('toast.type', 'error');
    expect($third->fresh()->disabled_at)->toBeNull();
});

test('a tailor can resend the verification email to an unverified user only', function () {
    Notification::fake();
    $unverified = User::factory()->unverified()->create();
    $verified = User::factory()->create();

    $this->actingAs($this->tailor)->post(route('users.verification', $unverified))->assertRedirect()->assertInertiaFlash('toast.type', 'success');
    Notification::assertSentTo($unverified, VerifyEmail::class);

    $this->actingAs($this->tailor)->post(route('users.verification', $verified))->assertRedirect()->assertInertiaFlash('toast.type', 'error');
    Notification::assertNotSentTo($verified, VerifyEmail::class);
});

test('a disabled tailor is not notified of new orders', function () {
    $disabled = User::factory()->tailor()->create(['disabled_at' => now()]);
    Notifier::toTailors('order', 'New order', 'Body');

    expect(AppNotification::query()->where('user_id', (string) $disabled->id)->count())->toBe(0)
        ->and(AppNotification::query()->where('user_id', (string) $this->tailor->id)->count())->toBe(1);
});
