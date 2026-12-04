<?php

namespace Database\Factories;

use App\Models\Payment;
use Illuminate\Database\Eloquent\Factories\Factory;
use MongoDB\BSON\ObjectId;

/**
 * @extends Factory<Payment>
 */
class PaymentFactory extends Factory
{
    protected $model = Payment::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'order_id' => (string) new ObjectId,
            'amount_sen' => fake()->numberBetween(10, 200) * 100,
            'kind' => 'deposit',
            'recorded_by' => (string) new ObjectId,
        ];
    }

    public function balance(): static
    {
        return $this->state(['kind' => 'balance']);
    }
}
