<?php

namespace App\Policies;

use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Auth\Access\Response;

class PaymentPolicy
{
    /** The receipt a customer sent in: that customer, or the tailor. */
    public function viewReceipt(User $user, Payment $payment): Response
    {
        if ($user->isTailor()) {
            return Response::allow();
        }

        $order = Order::query()->find((string) $payment->order_id);

        return $order && (string) $order->customer_id === (string) $user->id ? Response::allow() : Response::denyAsNotFound();
    }

    /** Verify or reject a submitted payment. CHIP confirms its own, so a tailor cannot. */
    public function verify(User $user, Payment $payment): Response
    {
        return $user->isTailor() && $payment->method !== 'chip' ? Response::allow() : Response::deny();
    }
}
