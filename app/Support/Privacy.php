<?php

namespace App\Support;

use App\Models\AppNotification;
use App\Models\Design;
use App\Models\Message;
use App\Models\Order;
use App\Models\OrderAmendment;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * What the shop keeps about a person, how it is handed back to them, and when it is let go.
 * Raise VERSION whenever the privacy notice changes in a way people should agree to again.
 */
class Privacy
{
    public const VERSION = '2026-12';

    /** Orders, payments and messages are the shop's accounting records: kept this many years. */
    public const RECORD_YEARS = 7;

    /** In-app notifications only matter for a while. */
    public const NOTIFICATION_MONTHS = 12;

    /**
     * Everything held about a person, as plain data for "Download my data". File paths on the
     * server are left out: the files themselves are reached through the order pages.
     *
     * @return array<string, mixed>
     */
    public static function export(User $user): array
    {
        $id = (string) $user->getKey();
        $orders = Order::query()->where('customer_id', $id)->get();
        $orderIds = $orders->map(fn (Order $order) => (string) $order->getKey())->all();

        return [
            'exported_at' => now()->toIso8601String(),
            'privacy_notice_version' => $user->privacy_version,
            'account' => self::clean($user),
            'orders' => $orders->map(self::clean(...))->all(),
            'payments' => Payment::query()->whereIn('order_id', $orderIds)->get()->map(self::clean(...))->all(),
            'change_requests' => OrderAmendment::query()->whereIn('order_id', $orderIds)->get()->map(self::clean(...))->all(),
            'messages' => Message::query()->where('user_id', $id)->get()->map(self::clean(...))->all(),
            'notifications' => AppNotification::query()->where('user_id', $id)->get()->map(self::clean(...))->all(),
            'designs' => Design::query()->where('user_id', $id)->get()->map(self::clean(...))->all(),
        ];
    }

    /**
     * Applies the retention rules and returns how many notifications were deleted and
     * accounts anonymised.
     *
     * @return array{notifications: int, accounts: int}
     */
    public static function purge(): array
    {
        $notifications = AppNotification::query()
            ->where('created_at', '<', Carbon::now()->subMonths(self::NOTIFICATION_MONTHS))
            ->delete();

        $cutoff = Carbon::now()->subYears(self::RECORD_YEARS);
        $accounts = 0;

        // A customer whose newest order is past the record period has no reason left to be named.
        $candidates = Order::query()->where('created_at', '<', $cutoff)->get(['customer_id'])
            ->pluck('customer_id')->filter()->unique();

        foreach ($candidates as $customerId) {
            $user = User::query()->find((string) $customerId);

            if ($user === null || $user->isTailor() || $user->deleted_at !== null
                || Order::query()->where('customer_id', (string) $customerId)->where('created_at', '>=', $cutoff)->exists()
                || $user->deletionBlockedReason() !== null) {
                continue;
            }

            $user->anonymise();
            $accounts++;
        }

        return ['notifications' => (int) $notifications, 'accounts' => $accounts];
    }

    /**
     * @return array<string, mixed>
     */
    private static function clean(Model $model): array
    {
        return self::withoutPaths($model->toArray());
    }

    /**
     * @param  array<mixed>  $data
     * @return array<mixed>
     */
    private static function withoutPaths(array $data): array
    {
        $kept = [];

        foreach ($data as $key => $value) {
            if (is_string($key) && ($key === 'path' || str_ends_with($key, '_path'))) {
                continue;
            }

            $kept[$key] = is_array($value) ? self::withoutPaths($value) : $value;
        }

        return $kept;
    }
}
