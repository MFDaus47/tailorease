<?php

use App\Models\User;
use Illuminate\Database\Migrations\Migration;

/**
 * Email verification used to be switched on but not enforced, so every account that exists
 * today signed up without it. They are marked verified once, so turning enforcement on does
 * not lock anyone out. A deleted account stays unverified. New accounts are not touched.
 */
return new class extends Migration
{
    public function up(): void
    {
        User::query()
            ->whereNull('email_verified_at')
            ->whereNull('deleted_at')
            ->toBase()
            ->update(['email_verified_at' => now()]);
    }

    public function down(): void
    {
        // Nobody can tell which accounts were verified by this migration.
    }
};
