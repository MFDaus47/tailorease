<?php

namespace App\Support;

use App\Models\AppNotification;
use App\Models\User;
use App\Notifications\OrderUpdate;
use Illuminate\Support\Facades\Cache;

/**
 * Every notification is saved for the in-app list. The ones that matter enough to
 * interrupt someone are also emailed (`mail: true`), unless that person turned email off.
 */
class Notifier
{
    /** At most one message email per order and person in this many minutes. */
    private const MESSAGE_MAIL_MINUTES = 15;

    public static function to(string $userId, string $type, string $title, string $body, ?string $orderId = null, string $audience = 'customer', bool $mail = false): void
    {
        AppNotification::create([
            'user_id' => $userId,
            'type' => $type,
            'title' => $title,
            'body' => $body,
            'order_id' => $orderId,
            'audience' => $audience === 'tailor' ? 'tailor' : 'customer',
            'read' => false,
        ]);

        if ($mail) {
            self::mail($userId, $type, $title, $body, $orderId);
        }
    }

    public static function toTailors(string $type, string $title, string $body, ?string $orderId = null, bool $mail = false): void
    {
        User::query()
            ->where('role', 'tailor')
            ->whereNull('disabled_at')
            ->get()
            ->each(function (User $user) use ($type, $title, $body, $orderId, $mail): void {
                self::to((string) $user->id, $type, $title, $body, $orderId, 'tailor', $mail);
            });
    }

    private static function mail(string $userId, string $type, string $title, string $body, ?string $orderId): void
    {
        $user = User::query()->find($userId);

        if (! $user || $user->deleted_at !== null || $user->disabled_at !== null || $user->email_notifications === false) {
            return;
        }

        // A chatty thread would otherwise send one email per line.
        if ($type === 'message' && ! Cache::add("mail:message:{$orderId}:{$userId}", true, now()->addMinutes(self::MESSAGE_MAIL_MINUTES))) {
            return;
        }

        $user->notify(new OrderUpdate($title, $body, $orderId));
    }
}
