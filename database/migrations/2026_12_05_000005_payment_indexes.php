<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The order page reads an order's payments by status, and the tailor's verify list reads
 * pending payments oldest first. The single status index from the previous migration is
 * covered by the second of these, so it goes.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $collection) {
            $collection->index(['order_id' => 1, 'status' => 1]);
            $collection->index(['status' => 1, 'created_at' => -1]);
            $collection->dropIndexIfExists('status_1');
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $collection) {
            $collection->dropIndexIfExists('order_id_1_status_1');
            $collection->dropIndexIfExists('status_1_created_at_-1');
            $collection->index('status');
        });
    }
};
