<?php

namespace App\Support;

use App\Models\User;
use App\Notifications\VerifyEmailLater;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;

/**
 * The two mails every account needs: their wording, in the shop's name instead of Laravel's, and what happens when the
 * mail server is down, slow or over its daily limit.
 */
class AuthMail
{
    /** In the session while the last verification mail could not be sent at once. */
    public const DELAYED = 'verification_delayed';

    /**
     * By now the account exists, so a failing mail server must not end the sign-up on an error page: a second try would
     * only hear that the address is taken. The queue sends the mail later, and the page says that it takes longer.
     *
     * @return bool Whether the mail server took it at once.
     */
    public static function sendVerification(User $user): bool
    {
        try {
            $user->notifyNow(new VerifyEmail);
            session()->forget(self::DELAYED);

            return true;
        } catch (TransportExceptionInterface $e) {
            report($e);
            $user->notify((new VerifyEmailLater($user))->delay(now()->addMinute()));
            session()->put(self::DELAYED, true);

            return false;
        }
    }

    public static function sendReset(User $user, #[\SensitiveParameter] string $token): void
    {
        try {
            $user->notifyNow(new ResetPassword($token));
        } catch (TransportExceptionInterface $e) {
            report($e);

            throw ValidationException::withMessages(['email' => 'We could not send the email just now. Please try again in a minute.']);
        }
    }

    public static function verify(User $user, string $url): MailMessage
    {
        $shop = config('app.name');

        return (new MailMessage)
            ->subject("Verify your {$shop} email")
            ->greeting('Hi '.($user->name ?: 'there').',')
            ->line("Thanks for joining {$shop}. Confirm your email address to start ordering and to get updates about your orders.")
            ->action('Verify email address', $url)
            ->line('This link works for '.config('auth.verification.expire', 60).' minutes. If you did not create an account, you can ignore this email.')
            ->salutation("The {$shop} team");
    }

    public static function reset(User $user, string $token): MailMessage
    {
        $shop = config('app.name');
        $url = url(route('password.reset', ['token' => $token, 'email' => $user->getEmailForPasswordReset()], false));
        $minutes = config('auth.passwords.'.config('auth.defaults.passwords').'.expire');

        return (new MailMessage)
            ->subject("Reset your {$shop} password")
            ->greeting('Hi '.($user->name ?: 'there').',')
            ->line("We received a request to reset the password of your {$shop} account.")
            ->action('Choose a new password', $url)
            ->line("This link works for {$minutes} minutes. If you did not ask for it, you can ignore this email and your password stays as it is.")
            ->salutation("The {$shop} team");
    }
}
