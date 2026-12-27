<?php

use App\Models\Order;
use App\Support\PickupCode;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * No two waiting orders share a pickup code. Orders already waiting to be collected get one.
 * Safe to run again.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $collection) {
            $collection->index('pickup_code', options: ['unique' => true, 'partialFilterExpression' => ['pickup_code' => ['$type' => 'string']]]);
        });

        Order::query()->where('status', 'ready')->where('fulfilment', '!=', 'delivery')->whereNull('pickup_code')->get()
            ->each(fn (Order $order) => Order::query()->whereKey($order->getKey())->toBase()->update(['pickup_code' => PickupCode::next()]));
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $collection) {
            $collection->dropIndexIfExists('pickup_code_1');
        });
    }
};
