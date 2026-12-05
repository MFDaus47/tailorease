<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Compound indexes that match the filters and sorts the app really runs: the tailor's
 * status lists, a customer's own orders, the chat for an order, the notification bell
 * (read on every page), and the product catalogue. Payments already have theirs.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $collection) {
            $collection->index(['status' => 1, 'created_at' => -1]);
            $collection->index(['customer_id' => 1, 'created_at' => -1]);
            $collection->index(['due_date' => 1]);
            $collection->index(['number' => 'text', 'order_name' => 'text', 'product_name' => 'text'], 'orders_search');
        });

        Schema::table('messages', function (Blueprint $collection) {
            $collection->index(['order_id' => 1, 'created_at' => 1]);
        });

        Schema::table('notifications', function (Blueprint $collection) {
            $collection->index(['user_id' => 1, 'audience' => 1, 'created_at' => -1]);
            $collection->index(['user_id' => 1, 'audience' => 1, 'read' => 1]);
        });

        Schema::table('products', function (Blueprint $collection) {
            $collection->index(['available' => 1, 'name' => 1]);
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $collection) {
            $collection->dropIndexIfExists('status_1_created_at_-1');
            $collection->dropIndexIfExists('customer_id_1_created_at_-1');
            $collection->dropIndexIfExists('due_date_1');
            $collection->dropIndexIfExists('orders_search');
        });

        Schema::table('messages', fn (Blueprint $collection) => $collection->dropIndexIfExists('order_id_1_created_at_1'));

        Schema::table('notifications', function (Blueprint $collection) {
            $collection->dropIndexIfExists('user_id_1_audience_1_created_at_-1');
            $collection->dropIndexIfExists('user_id_1_audience_1_read_1');
        });

        Schema::table('products', fn (Blueprint $collection) => $collection->dropIndexIfExists('available_1_name_1'));
    }
};
