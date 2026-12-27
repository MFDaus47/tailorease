<?php

namespace App\Policies;

use App\Models\Order;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Who may do what with an order. A customer who is not the owner is told the order does
 * not exist (404). A person with the wrong role is told no (403).
 */
class OrderPolicy
{
    /** Place a new order. Only customers do. */
    public function create(User $user): Response
    {
        return $this->customersOnly($user);
    }

    /** Read an order, its files and its messages: its customer, or the tailor. */
    public function view(User $user, Order $order): Response
    {
        return $user->isTailor() || $this->owns($user, $order) ? Response::allow() : Response::denyAsNotFound();
    }

    /** Edit and resubmit. Whether the status still allows it is the controller's call. */
    public function update(User $user, Order $order): Response
    {
        return $this->ownCustomer($user, $order);
    }

    /** Ask to change quantities, and answer the tailor's new terms. */
    public function amend(User $user, Order $order): Response
    {
        return $this->ownCustomer($user, $order);
    }

    /** Cancel: the tailor any order, a customer their own. Whether the status allows it is OrderStatus's call. */
    public function cancel(User $user, Order $order): Response
    {
        return $user->isTailor() ? Response::allow() : $this->ownCustomer($user, $order);
    }

    /** Pay, and see the payment pages. */
    public function pay(User $user, Order $order): Response
    {
        return $this->ownCustomer($user, $order);
    }

    /** Say a sent parcel arrived. */
    public function receive(User $user, Order $order): Response
    {
        return $this->ownCustomer($user, $order);
    }

    /** Write to the order's thread. */
    public function message(User $user, Order $order): Response
    {
        return $this->view($user, $order);
    }

    /** Accept or reject a pending order. */
    public function decide(User $user, Order $order): Response
    {
        return $this->tailorsOnly($user);
    }

    /** Move an accepted order along the production line. */
    public function advance(User $user, Order $order): Response
    {
        return $this->tailorsOnly($user);
    }

    /** Record money taken at the shop. */
    public function recordPayment(User $user, Order $order): Response
    {
        return $this->tailorsOnly($user);
    }

    private function ownCustomer(User $user, Order $order): Response
    {
        if ($user->isTailor()) {
            return Response::deny('Tailors do not place or pay for orders.');
        }

        return $this->owns($user, $order) ? Response::allow() : Response::denyAsNotFound();
    }

    private function customersOnly(User $user): Response
    {
        return $user->isTailor() ? Response::deny('Tailors do not place orders.') : Response::allow();
    }

    private function tailorsOnly(User $user): Response
    {
        return $user->isTailor() ? Response::allow() : Response::deny();
    }

    private function owns(User $user, Order $order): bool
    {
        return (string) $order->customer_id === (string) $user->id;
    }
}
