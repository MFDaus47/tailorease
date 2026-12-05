<?php

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Support\Facades\Notification;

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
