<?php

namespace Database\Factories;

use App\Models\Design;
use Illuminate\Database\Eloquent\Factories\Factory;
use MongoDB\BSON\ObjectId;

/**
 * @extends Factory<Design>
 */
class DesignFactory extends Factory
{
    protected $model = Design::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => (string) new ObjectId,
            'name' => fake()->words(2, true),
            'product_type' => 'tshirt',
            'shirt_color' => '#ffffff',
            'elements' => [],
        ];
    }
}
