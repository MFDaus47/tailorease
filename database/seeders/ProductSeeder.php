<?php

namespace Database\Seeders;

use App\Models\Product;
use Illuminate\Database\Seeder;

class ProductSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // TODO(reezal): fabric, colours, lead time and minimum order below are placeholders. Edit them in Manage catalog.
        $products = [
            [
                'name' => 'Collarless T-Shirt Short Sleeve',
                'fabric' => '100% combed cotton, 160 gsm',
                'colours' => 'White, black, navy, red, royal blue, grey',
                'lead_time' => '14 to 21 working days',
                'minimum_order' => '6 pieces per design',
                'description' => 'A round-neck tee with short sleeves, cut and sewn to order for teams, clubs and events.',
                'category' => 'Collarless',
                'image_path' => '/products-images/Collarless-shirt-short-sleeve.jpg',
                'model_path' => '/models/collarless_short.glb',
                'base_price_sen' => 3500,
                'deposit_rate' => 0.5,
                'available' => true,
                'rating' => 4.9,
            ],
            [
                'name' => 'Collared Retro',
                'fabric' => 'Quick-dry polyester knit, 150 gsm',
                'colours' => 'Any colour combination of body, sleeves and collar',
                'lead_time' => '14 to 21 working days',
                'minimum_order' => '6 pieces per design',
                'description' => 'A retro-style jersey with a fold-over collar, sewn to order in your colours.',
                'category' => 'Shirts',
                'image_path' => '/products-images/Collared-retro.jpg',
                'model_path' => '/models/collared_retro.glb',
                'base_price_sen' => 4500,
                'deposit_rate' => 0.5,
                'available' => true,
                'rating' => 4.8,
            ],
            [
                'name' => 'V-Neck NFL',
                'fabric' => 'Quick-dry polyester mesh, 140 gsm',
                'colours' => 'Any colour combination of body and sleeves',
                'lead_time' => '14 to 21 working days',
                'minimum_order' => '6 pieces per design',
                'description' => 'A V-neck jersey in the football style, made for match days and full team sets.',
                'category' => 'V-Neck',
                'image_path' => '/products-images/Vneck-nfl.jpg',
                'model_path' => '/models/vneck_jersey.glb',
                'base_price_sen' => 4500,
                'deposit_rate' => 0.5,
                'available' => true,
                'rating' => 4.7,
            ],
            [
                'name' => 'Collared Polo',
                'fabric' => 'Cotton and polyester pique, 200 gsm',
                'colours' => 'White, black, navy, maroon, green, grey',
                'lead_time' => '14 to 21 working days',
                'minimum_order' => '6 pieces per design',
                'description' => 'A classic polo with a collar and button placket, for clubs, staff and events.',
                'category' => 'Collared',
                'image_path' => '/products-images/Collar-polo.jpg',
                'model_path' => '/models/polo.glb',
                'base_price_sen' => 3500,
                'deposit_rate' => 0.5,
                'available' => true,
                'rating' => 5.0,
            ],
            [
                'name' => 'Muslimah',
                'fabric' => 'Soft stretch cotton blend, 170 gsm',
                'colours' => 'Black, navy, maroon, olive, dusty pink',
                'lead_time' => '14 to 21 working days',
                'minimum_order' => '6 pieces per design',
                'description' => 'A long-sleeved, longer-length top, sewn to your sizes.',
                'category' => 'Muslimah',
                'image_path' => '/products-images/Muslimah.jpg',
                'model_path' => '/models/muslimah_long.glb',
                'base_price_sen' => 3500,
                'deposit_rate' => 0.5,
                'available' => true,
                'rating' => 4.6,
            ],
            [
                'name' => 'Tailored Blazer',
                'fabric' => 'Wool-blend suiting',
                'colours' => 'Black, charcoal, navy',
                'lead_time' => 'About 4 weeks',
                'minimum_order' => '1 piece',
                'description' => 'A structured blazer with clean lines. Not taking orders right now.',
                'category' => 'Suits',
                'image_path' => '/products-images/Collared-retro.jpg',
                'base_price_sen' => 24000,
                'deposit_rate' => 0.5,
                'available' => false,
                'rating' => 4.7,
            ],
        ];

        foreach ($products as $product) {
            // Never overwrite what the tailor typed in Manage catalog.
            $existing = Product::query()->where('name', $product['name'])->first();

            foreach (['fabric', 'colours', 'lead_time', 'minimum_order'] as $field) {
                if ($existing && filled($existing->getAttribute($field))) {
                    unset($product[$field]);
                }
            }

            Product::updateOrCreate(
                [
                    'name' => $product['name'],
                ],
                $product
            );
        }
    }
}
