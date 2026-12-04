<?php

use App\Models\Payment;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Payments used to be recorded the moment a customer pressed a button. Those are kept as
 * verified payments with the method "legacy", so existing orders keep their paid totals.
 * Only the first live payment of each kind per order gets an active_key; the unique index
 * on it is what stops a second one.
 */
return new class extends Migration
{
    public function up(): void
    {
        $seen = [];

        Payment::query()->orderBy('_id')->get()->each(function (Payment $payment) use (&$seen): void {
            $attributes = $payment->getAttributes();
            $key = ($attributes['order_id'] ?? '').':'.($attributes['kind'] ?? '');
            $set = [];

            if (! isset($attributes['status'])) {
                $set += [
                    'status' => Payment::VERIFIED,
                    'method' => 'legacy',
                    'submitted_by' => $attributes['recorded_by'] ?? null,
                ];
            }

            $live = in_array($set['status'] ?? $attributes['status'], [Payment::PENDING, Payment::VERIFIED], true);
            $set['active_key'] = $live && ! isset($seen[$key]) ? $key : null;

            if ($live) {
                $seen[$key] = true;
            }

            $payment->newQuery()->whereKey($payment->getKey())->toBase()->update([
                '$set' => $set,
                '$unset' => ['recorded_by' => ''],
            ]);
        });

        Schema::table('payments', function (Blueprint $collection) {
            $collection->index(
                ['active_key' => 1],
                options: ['unique' => true, 'partialFilterExpression' => ['active_key' => ['$type' => 'string']]],
            );
            $collection->index('status');
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $collection) {
            $collection->dropIndex('active_key_1');
            $collection->dropIndex('status_1');
        });
    }
};
