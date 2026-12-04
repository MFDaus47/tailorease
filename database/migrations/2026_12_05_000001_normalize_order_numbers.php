<?php

use App\Models\Order;
use App\Models\Product;
use App\Support\OrderNumbers;
use Illuminate\Database\Migrations\Migration;

/**
 * Older orders were saved from multipart form posts, so their quantities and money are
 * strings ("4", "140"). Convert them to numbers, and give products with no deposit rate
 * the default. Safe to run more than once.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Saving an order runs it through OrderNumbers and writes any value that was a string.
        Order::query()->get()->each(fn (Order $order) => $order->save());

        Product::query()->whereNull('deposit_rate')->update(['deposit_rate' => OrderNumbers::DEFAULT_DEPOSIT_RATE]);
    }

    public function down(): void
    {
        // The numbers stay numbers.
    }
};
