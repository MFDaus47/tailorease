<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** The WhatsApp gateway can deliver the same reply twice; the unique id drops the second. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('messages', function (Blueprint $collection) {
            $collection->index(
                ['wa_id' => 1],
                options: ['unique' => true, 'partialFilterExpression' => ['wa_id' => ['$type' => 'string']]],
            );
        });
    }

    public function down(): void
    {
        Schema::table('messages', function (Blueprint $collection) {
            $collection->dropIndexIfExists('wa_id_1');
        });
    }
};
