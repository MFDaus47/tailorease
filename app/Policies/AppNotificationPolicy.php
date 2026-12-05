<?php

namespace App\Policies;

use App\Models\AppNotification;
use App\Models\User;
use Illuminate\Auth\Access\Response;

class AppNotificationPolicy
{
    /** A notification is for one person, in the role they had when it was sent. */
    public function update(User $user, AppNotification $notification): Response
    {
        $mine = (string) $notification->user_id === (string) $user->id
            && (string) $notification->audience === AppNotification::audienceFor($user);

        return $mine ? Response::allow() : Response::denyAsNotFound();
    }
}
