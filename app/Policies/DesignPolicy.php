<?php

namespace App\Policies;

use App\Models\Design;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * A design belongs to the customer who made it. The tailor may look at it, to produce it,
 * but never change it.
 */
class DesignPolicy
{
    public function view(User $user, Design $design): Response
    {
        return $user->isTailor() || $this->owns($user, $design) ? Response::allow() : Response::denyAsNotFound();
    }

    public function update(User $user, Design $design): Response
    {
        if ($this->owns($user, $design)) {
            return Response::allow();
        }

        return $user->isTailor() ? Response::deny('Designs can only be changed by the customer who made them.') : Response::denyAsNotFound();
    }

    private function owns(User $user, Design $design): bool
    {
        return (string) $design->user_id === (string) $user->id;
    }
}
