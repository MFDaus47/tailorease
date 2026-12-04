<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

/**
 * What the shop sells: products and the designer's stickers. It creates no users and is safe
 * to run on a real server, and again later (each row is matched by name or slug).
 */
class CatalogSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            ProductSeeder::class,
            StickerSeeder::class,
        ]);
    }
}
