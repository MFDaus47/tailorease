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
     * A verified deposit by default, which is what a settled order has.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'order_id' => (string) new ObjectId,
            'kind' => 'deposit',
            'method' => 'bank_transfer',
            'amount_sen' => fake()->numberBetween(10, 200) * 100,
            'status' => Payment::VERIFIED,
            'reference' => strtoupper(fake()->bothify('REF-########')),
            'submitted_by' => (string) new ObjectId,
            'verified_by' => (string) new ObjectId,
            'verified_at' => now(),
        ];
    }

    public function balance(): static
    {
        return $this->state(['kind' => 'balance']);
    }

    public function pending(): static
    {
        return $this->state(['status' => Payment::PENDING, 'verified_by' => null, 'verified_at' => null]);
    }

    public function rejected(): static
    {
        return $this->state(['status' => Payment::REJECTED, 'note' => 'Not received']);
    }
}
