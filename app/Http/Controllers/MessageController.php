<?php

namespace App\Http\Controllers;

use App\Models\Message;
use App\Models\Order;
use App\Support\Notifier;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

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

        Message::create([
            'order_id' => (string) $order->id,
            'user_id' => (string) $request->user()->id,
            'body' => $data['body'],
            'sender_role' => $role,
        ]);

        if ($isTailor) {
            Notifier::to(
                (string) $order->customer_id,
                'message',
                'New message on your order',
                $data['body'],
                (string) $order->id,
                mail: true,
            );
        } else {
            Notifier::toTailors(
                'message',
                'New customer message',
                $data['body'],
                (string) $order->id,
                mail: true,
            );
        }

        return back()->with('success', 'Message sent.');
    }
}
