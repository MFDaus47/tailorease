<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * The catalog everywhere; demo accounts only on a developer's machine or in tests.
     */
    public function run(): void
    {
        $this->call(CatalogSeeder::class);

        if (app()->environment(['local', 'testing'])) {
            $this->call(DemoSeeder::class);
        }
    }
}
