<?php

namespace App\Http\Controllers;

use App\Jobs\SendWhatsAppMessage;
use App\Jobs\SendWhatsAppToTailors;
use App\Models\Message;
use App\Models\Order;
use App\Models\User;
use App\Support\Notifier;
use App\Support\WhatsApp;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;

class MessageController extends Controller
{
    public function store(Request $request, Order $order): RedirectResponse
    {
        Gate::authorize('message', $order);
        $isTailor = $request->user()->isTailor();

        $data = $request->validate([
            'body' => ['required', 'string', 'max:2000'],
        ]);

        $role = $isTailor ? 'tailor' : 'customer';

        $message = Message::create([
            'order_id' => (string) $order->id,
            'user_id' => (string) $request->user()->id,
            'body' => $data['body'],
            'sender_role' => $role,
        ]);

        if ($isTailor) {
            // A customer on WhatsApp gets it there first; the job emails if that fails or goes unanswered.
            $customer = User::query()->find($order->customer_id);
            $reason = $customer ? WhatsApp::ineligibleReason($customer) : 'no_customer';
            $viaWhatsApp = $reason === null;

            Log::info('whatsapp.route', [
                'order' => (string) $order->id,
                'message' => (string) $message->id,
                'via_whatsapp' => $viaWhatsApp,
                'reason' => $reason,
                'to' => $customer ? WhatsApp::mask($customer->phone) : null,
            ]);

            Notifier::to(
                (string) $order->customer_id,
                'message',
                'New message on your order',
                $data['body'],
                (string) $order->id,
                mail: ! $viaWhatsApp,
            );

            if ($viaWhatsApp) {
                // Right after the response, not through the queue: a sleeping or dead worker must not delay it.
                SendWhatsAppMessage::dispatchAfterResponse((string) $message->id);
            }
        } else {
            Notifier::toTailors(
                'message',
                'New customer message',
                $data['body'],
                (string) $order->id,
                mail: true,
            );

            if (WhatsApp::enabled() && config('whatsapp.tailor_number') !== '') {
                SendWhatsAppToTailors::dispatchAfterResponse((string) $message->id);
            }
        }

        // The message shows up in the conversation, which says it was sent.
        return back();
    }
}
