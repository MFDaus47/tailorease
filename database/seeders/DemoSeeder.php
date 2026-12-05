<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use RuntimeException;

/**
 * Two accounts with a known password, so a developer can sign in. This must never run on a
 * real server: use `php artisan tailor:create` there.
 */
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        if (app()->isProduction()) {
            throw new RuntimeException('The demo seeder creates accounts with a known password and will not run in production. Use php artisan tailor:create.');
        }

        foreach ([
            ['name' => 'Demo Tailor', 'email' => 'tailor@tailorease.test', 'phone' => '0120000001', 'role' => 'tailor'],
            ['name' => 'Demo Customer', 'email' => 'customer@tailorease.test', 'phone' => '0120000002', 'role' => 'customer'],
        ] as $account) {
            $user = User::query()->firstOrNew(['email' => $account['email']]);
            $user->forceFill([...$account, 'password' => '12345678', 'email_verified_at' => now()])->save();
        }
    }
}
