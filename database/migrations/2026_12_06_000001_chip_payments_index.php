<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** CHIP's callback finds its payment by purchase id. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $collection) {
            $collection->index(['chip_purchase_id' => 1]);
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $collection) {
            $collection->dropIndexIfExists('chip_purchase_id_1');
        });
    }
};
