<?php

use App\Models\User;
use App\Notifications\VerifyEmailLater;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Notifications\SendQueuedNotifications;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\URL;

test('a user has to verify their email before using the app', function () {
    $user = User::factory()->unverified()->create();

    expect($user)->toBeInstanceOf(MustVerifyEmail::class);

    foreach (['dashboard', 'catalog', 'my-orders', 'order-form', 'notifications', 'security.edit'] as $route) {
        $this->actingAs($user)->get(route($route))->assertRedirect(route('verification.notice'));
    }

    // What stays open: the notice, and the profile, so a mistyped email can be corrected.
    $this->actingAs($user)->get(route('verification.notice'))->assertOk();
    $this->actingAs($user)->get(route('profile.edit'))->assertOk();
});

test('registering sends the verification mail and does not unlock the app', function () {
    Notification::fake();

    $this->post(route('register.store'), [
        'name' => 'New Customer',
        'email' => 'new@example.com',
        'phone' => '0123456789',
        'password' => 'password',
        'password_confirmation' => 'password',
        'consent' => '1',
    ]);

    $user = User::query()->where('email', 'new@example.com')->firstOrFail();

    Notification::assertSentTo($user, VerifyEmail::class);
    expect($user->email_verified_at)->toBeNull();
    $this->get(route('dashboard'))->assertRedirect(route('verification.notice'));
});

test('a mail server that fails does not break the sign-up, and the mail is tried again', function () {
    config(['mail.default' => 'smtp', 'mail.mailers.smtp.host' => '127.0.0.1', 'mail.mailers.smtp.port' => 1]);
    Queue::fake();

    $this->post(route('register.store'), [
        'name' => 'New Customer',
        'email' => 'new@example.com',
        'phone' => '0123456789',
        'password' => 'password',
        'password_confirmation' => 'password',
        'consent' => '1',
    ])->assertRedirect(route('dashboard', absolute: false));

    $this->assertAuthenticated();
    Queue::assertPushed(SendQueuedNotifications::class, fn ($job) => $job->notification instanceof VerifyEmailLater);
    $this->get(route('verification.notice'))
        ->assertInertia(fn ($page) => $page->component('auth/verify-email')->where('email', 'new@example.com')->where('delayed', true));
});

test('the link in a mail that is sent later is the one made for the visitor', function () {
    $user = User::factory()->unverified()->create();

    URL::forceScheme('https');
    URL::useOrigin('https://shop.test');
    $queued = serialize(new VerifyEmailLater($user));
    URL::forceScheme('http');
    URL::useOrigin('http://worker.internal');
    $mail = unserialize($queued)->toMail($user);

    expect($mail->actionUrl)->toStartWith('https://shop.test/email/verify/'.$user->id)
        ->and($mail->subject)->toBe('Verify your Tailor-Ease email');
});

test('a password reset says so when the mail cannot be sent', function () {
    config(['mail.default' => 'smtp', 'mail.mailers.smtp.host' => '127.0.0.1', 'mail.mailers.smtp.port' => 1]);
    $user = User::factory()->create(['email' => 'reset@example.com']);

    $this->from(route('password.request'))->post(route('password.email'), ['email' => $user->email])
        ->assertRedirect(route('password.request'))
        ->assertSessionHasErrors(['email' => 'We could not send the email just now. Please try again in a minute.']);
});

test('an old verification link leads back to where a new one is sent', function (int $minutes, string $email) {
    $user = User::factory()->unverified()->create(['email' => 'new@example.com']);
    $link = URL::temporarySignedRoute('verification.verify', now()->addMinutes($minutes), ['id' => $user->id, 'hash' => sha1($email)]);

    $this->actingAs($user)->get($link)
        ->assertRedirect(route('verification.notice'))
        ->assertInertiaFlash('toast.message', 'That link no longer works. Press "Send it again" for a new one.');
    expect($user->fresh()->email_verified_at)->toBeNull();
})->with([
    'too old' => [-1, 'new@example.com'],
    'made for the address before it was corrected' => [30, 'mistyped@example.com'],
]);

test('an email address is stored in small letters, so signing in finds it', function () {
    $user = User::factory()->create(['email' => 'old@example.com']);

    $this->actingAs($user)->patch(route('profile.update'), ['name' => $user->name, 'email' => 'New.Name@Example.com', 'phone' => '0123456789'])
        ->assertSessionHasNoErrors();
    expect($user->fresh()->email)->toBe('new.name@example.com');

    auth()->logout();
    $this->post(route('login.store'), ['email' => 'New.Name@Example.com', 'password' => 'password']);
    $this->assertAuthenticated();
});

test('the verification mail is in the shop\'s name and carries the link', function () {
    $user = User::factory()->unverified()->create(['name' => 'Aisyah']);
    $mail = (new VerifyEmail)->toMail($user);
    $text = collect([$mail->subject, $mail->greeting, ...$mail->introLines, $mail->actionText, ...$mail->outroLines])->implode(' ');

    expect($mail->subject)->toBe('Verify your Tailor-Ease email')
        ->and($text)->toContain('Aisyah')->toContain('Tailor-Ease')
        ->and($mail->actionUrl)->toContain('/email/verify/'.$user->id)
        ->and($mail->actionUrl)->toContain('signature=');
});

test('the password reset mail is in the shop\'s name and carries a working link', function () {
    $user = User::factory()->create(['email' => 'reset@example.com']);
    $mail = (new ResetPassword('the-token'))->toMail($user);
    $text = collect([$mail->subject, ...$mail->introLines, ...$mail->outroLines])->implode(' ');

    expect($mail->subject)->toBe('Reset your Tailor-Ease password')
        ->and($text)->toContain('Tailor-Ease')->toContain('60 minutes')
        ->and($mail->actionUrl)->toContain('/reset-password/the-token')
        ->and($mail->actionUrl)->toContain('email=reset%40example.com');
});

test('changing the email address asks for it to be verified again', function () {
    Notification::fake();
    $user = User::factory()->create(['email' => 'old@example.com']);

    $this->actingAs($user)->patch(route('profile.update'), ['name' => $user->name, 'email' => 'new@example.com', 'phone' => '0123456789'])
        ->assertSessionHasNoErrors();

    Notification::assertSentTo($user->fresh(), VerifyEmail::class);
    expect($user->fresh()->email_verified_at)->toBeNull();
});

test('saving the profile without changing the email sends nothing', function () {
    Notification::fake();
    $user = User::factory()->create();

    $this->actingAs($user)->patch(route('profile.update'), ['name' => 'Someone Else', 'email' => $user->email]);

    Notification::assertNothingSent();
});

test('the migration verifies the accounts that existed before verification was enforced', function () {
    $old = User::factory()->unverified()->create();
    $gone = User::factory()->unverified()->create();
    $gone->anonymise();

    (require database_path('migrations/2026_12_05_000008_verify_existing_users.php'))->up();

    expect($old->fresh()->email_verified_at)->not->toBeNull()
        ->and($gone->fresh()->email_verified_at)->toBeNull();
});

test('the example environment names the shop and does not send mail to the log', function () {
    $env = file_get_contents(base_path('.env.example'));

    expect($env)->toContain('APP_NAME="Tailor-Ease"')
        ->and($env)->not->toContain('MAIL_MAILER=log')
        ->and($env)->not->toContain('hello@example.com');
});
