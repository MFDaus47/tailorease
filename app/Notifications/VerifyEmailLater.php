<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;

/**
 * The verification mail for when the mail server would not take it at once: the queue tries again. It carries the link
 * made during the visitor's own request, because a queue worker does not know which address they came in on.
 */
class VerifyEmailLater extends VerifyEmail implements ShouldQueue
{
    use Queueable;

    public int $tries = 5;

    public string $url;

    public function __construct(User $user)
    {
        $this->url = parent::verificationUrl($user);
    }

    /** @return array<int, int> Seconds between tries. Together they stay inside the hour that the link lives. */
    public function backoff(): array
    {
        return [60, 300, 900, 1800];
    }

    protected function verificationUrl($notifiable): string
    {
        return $this->url;
    }
}
