<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Customers' requests to change the quantities on an order. Safe to run again. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_amendments', function (Blueprint $collection) {
            $collection->index('order_id');
            $collection->index('status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_amendments');
    }
};
