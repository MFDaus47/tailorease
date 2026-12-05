<?php

namespace Database\Factories;

use App\Models\Product;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Product>
 */
class ProductFactory extends Factory
{
    protected $model = Product::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->unique()->word().' '.fake()->word().' Shirt',
            'description' => fake()->sentence(),
            'category' => fake()->randomElement(['Shirts', 'Jackets', 'Trousers']),
            'image_path' => '/products-images/test.jpg',
            'base_price_sen' => fake()->numberBetween(25, 90) * 100,
            'deposit_rate' => 0.5,
            'available' => true,
            'rating' => 0.0,
        ];
    }

    public function unavailable(): static
    {
        return $this->state(['available' => false]);
    }
}
