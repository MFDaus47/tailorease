<?php

namespace Database\Factories;

use App\Models\Message;
use Illuminate\Database\Eloquent\Factories\Factory;
use MongoDB\BSON\ObjectId;

/**
 * @extends Factory<Message>
 */
class MessageFactory extends Factory
{
    protected $model = Message::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'order_id' => (string) new ObjectId,
            'user_id' => (string) new ObjectId,
            'body' => fake()->sentence(),
            'sender_role' => 'customer',
        ];
    }

    public function fromTailor(): static
    {
        return $this->state(['sender_role' => 'tailor']);
    }
}
