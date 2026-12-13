<?php

namespace App\Jobs;

use App\Models\Message;
use App\Models\Order;
use App\Models\User;
use App\Support\Notifier;
use App\Support\Phone;
use App\Support\WhatsApp;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;

/**
 * Sends a tailor's message to the customer's WhatsApp. If that cannot be done (customer opted
 * out since, gateway down), the email goes at once; if it was sent, the email waits to see
 * whether the customer answers.
 */
class SendWhatsAppMessage implements ShouldQueue
{
    use Queueable;

    public function __construct(public string $messageId) {}

    public function handle(): void
    {
        $message = Message::query()->find($this->messageId);
        $order = $message ? Order::query()->find($message->order_id) : null;
        $customer = $order ? User::query()->find($order->customer_id) : null;

        if (! $message || ! $order || ! $customer) {
            Log::info('whatsapp.job', ['message' => $this->messageId, 'outcome' => 'gone']);

            return;
        }

        $chatId = Phone::whatsappId($customer->phone);
        $text = "Tailor-Ease, order {$order->number}: {$message->body}";
        $reason = WhatsApp::ineligibleReason($customer);

        if ($chatId !== null && $reason === null && WhatsApp::send($chatId, $text)) {
            // Marks the thread bubble "via WhatsApp", and lets a reply from a hidden sender find who it was sent to.
            $message->update(['channel' => 'whatsapp']);
            Log::info('whatsapp.job', ['message' => $this->messageId, 'outcome' => 'sent', 'to' => WhatsApp::mask($chatId)]);
            EmailAfterNoReply::dispatch((string) $message->id)
                ->delay(now()->addMinutes((int) config('whatsapp.email_fallback_minutes')));

            return;
        }

        Log::info('whatsapp.job', ['message' => $this->messageId, 'outcome' => 'email_now', 'reason' => $reason ?? 'gateway_failed']);
        Notifier::mail((string) $customer->id, 'message', 'New message on your order', (string) $message->body, (string) $order->id);
    }
}
