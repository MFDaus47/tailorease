<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * The email twin of an in-app notification. Sent through the queue so a slow mail server
 * never slows a request.
 */
class OrderUpdate extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(
        public readonly string $title,
        public readonly string $body,
        public readonly ?string $orderId = null,
    ) {}

    /** @return array<int, string> */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $shop = (string) config('app.name');

        $mail = (new MailMessage)
            ->subject("{$shop}: {$this->title}")
            ->greeting('Hello '.($notifiable->name ?? '').',')
            ->line($this->body);

        if ($this->orderId) {
            $mail->action('View the order', route('order-tracking', $this->orderId));
        }

        return $mail->line('You get these emails because of your notification settings. You can turn them off on your profile page; you will still see updates in the app.');
    }
}
