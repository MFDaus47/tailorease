<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Notifications\Messages\MailMessage;

/**
 * The wording of the two mails every account needs, in the shop's name instead of Laravel's.
 */
class AuthMail
{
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
