<?php

namespace App\Jobs;

use App\Models\Message;
use App\Models\Order;
use App\Support\Notifier;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;

/** Runs some time after a WhatsApp message went out: emails it only if the customer has stayed silent. */
class EmailAfterNoReply implements ShouldQueue
{
    use Queueable;

    public function __construct(public string $messageId) {}

    public function handle(): void
    {
        $message = Message::query()->find($this->messageId);

        if (! $message) {
            Log::info('whatsapp.fallback', ['message' => $this->messageId, 'outcome' => 'gone']);

            return;
        }

        $answered = Message::query()
            ->where('order_id', $message->order_id)
            ->where('sender_role', 'customer')
            ->where('created_at', '>', $message->created_at)
            ->exists();

        Log::info('whatsapp.fallback', ['message' => $this->messageId, 'outcome' => $answered ? 'customer_replied_no_email' : 'emailing']);

        if ($answered) {
            return;
        }

        $customerId = Order::query()->find($message->order_id)?->customer_id;

        if ($customerId !== null) {
            Notifier::mail((string) $customerId, 'message', 'New message on your order', (string) $message->body, (string) $message->order_id);
        }
    }
}
