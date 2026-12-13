<?php

namespace App\Jobs;

use App\Models\Message;
use App\Models\Order;
use App\Support\Phone;
use App\Support\WhatsApp;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;

/** Tells the shop's WhatsApp number (`WHATSAPP_TAILOR_NUMBER`) that a customer wrote in an order thread. The email still goes either way. */
class SendWhatsAppToTailors implements ShouldQueue
{
    use Queueable;

    public function __construct(public string $messageId) {}

    public function handle(): void
    {
        $message = Message::query()->find($this->messageId);
        $order = $message ? Order::query()->find($message->order_id) : null;
        $number = (string) config('whatsapp.tailor_number');
        $chatId = Phone::whatsappId($number);

        $sent = $message && $order && $chatId !== null
            && WhatsApp::send($chatId, "Tailor-Ease, order {$order->number}: customer wrote: {$message->body}");

        Log::info('whatsapp.tailor_job', [
            'message' => $this->messageId,
            'to' => WhatsApp::mask($number),
            'outcome' => $sent ? 'sent' : 'skipped',
            'reason' => $sent ? null : (! $message || ! $order ? 'gone' : ($chatId === null ? 'no_tailor_number' : 'gateway_failed')),
        ]);
    }
}
