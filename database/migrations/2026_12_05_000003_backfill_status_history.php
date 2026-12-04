<?php

use App\Models\Order;
use Illuminate\Database\Migrations\Migration;
use MongoDB\BSON\UTCDateTime;

/**
 * Orders made before status history existed get one entry that says where they stood when
 * the history began. Their earlier steps were never recorded, so none are invented.
 * Orders that already have history are left alone, so this is safe to run again.
 */
return new class extends Migration
{
    public function up(): void
    {
        Order::query()->get()->each(function (Order $order): void {
            if (! empty($order->status_history)) {
                return;
            }

            $since = $order->updated_at ?? $order->created_at ?? now();

            $entry = [
                'from' => null,
                'to' => (string) ($order->status ?: 'pending'),
                'at' => new UTCDateTime($since),
                'by_user_id' => null,
                'by_role' => 'system',
                'note' => 'Status when history began',
            ];

            $order->newQuery()->whereKey($order->getKey())->toBase()->update(['$set' => ['status_history' => [$entry]]]);
        });
    }

    public function down(): void
    {
        // The history stays.
    }
};
