<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * A plain email to the shop owner that something needs attention. Not queued: it reports on
 * the queue, so it must not depend on it.
 */
class OpsAlert extends Notification
{
    /** @param list<string> $problems */
    public function __construct(public readonly array $problems) {}

    /** @return array<int, string> */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $mail = (new MailMessage)->subject(config('app.name').': needs attention');

        foreach ($this->problems as $problem) {
            $mail->line($problem);
        }

        return $mail;
    }
}
