<?php

namespace Database\Factories;

use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use MongoDB\BSON\ObjectId;

/**
 * Orders are built the way the app stores them: numeric sizes, quantities and money, and an
 * `items` list whose first entry is mirrored on the top-level fields.
 *
 * @extends Factory<Order>
 */
class OrderFactory extends Factory
{
    protected $model = Order::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'customer_id' => fn () => (string) User::factory()->create()->id,
            'order_name' => null,
            'due_date' => now()->addDays(fake()->numberBetween(7, 30))->toDateString(),
            'notes' => null,
            'status' => 'pending',
            ...self::pricing([self::line(
                (string) new ObjectId,
                fake()->word().' '.fake()->word().' Shirt',
                fake()->numberBetween(25, 90) * 100,
                0.5,
                ['M' => fake()->numberBetween(1, 6), 'L' => fake()->numberBetween(0, 4)],
            )]),
        ];
    }

    public function forCustomer(User $customer): static
    {
        return $this->state(['customer_id' => (string) $customer->id]);
    }

    /**
     * Price the order from a real product. `$sizes` maps size to quantity.
     *
     * @param  array<string, int>  $sizes
     */
    public function forProduct(Product $product, array $sizes = ['M' => 2]): static
    {
        return $this->state(self::pricing([self::line(
            (string) $product->id,
            (string) $product->name,
            (int) $product->base_price_sen,
            (float) ($product->deposit_rate ?? 0.5),
            $sizes,
        )]));
    }

    /** Two products on one order. */
    public function multiItem(): static
    {
        return $this->state(fn () => self::pricing([
            self::line((string) new ObjectId, 'Plain Tee', 3000, 0.5, ['M' => 3]),
            self::line((string) new ObjectId, 'Polo Shirt', 4500, 0.3, ['S' => 1, 'L' => 2]),
        ]));
    }

    public function pending(): static
    {
        return $this->state(['status' => 'pending']);
    }

    public function accepted(): static
    {
        return $this->state(['status' => 'accepted']);
    }

    public function depositPaid(): static
    {
        return $this->state(['status' => 'deposit_paid']);
    }

    public function inProduction(): static
    {
        return $this->state(['status' => 'in_production']);
    }

    public function qualityCheck(): static
    {
        return $this->state(['status' => 'quality_check']);
    }

    public function ready(): static
    {
        return $this->state(['status' => 'ready']);
    }

    public function completed(): static
    {
        return $this->state(['status' => 'completed']);
    }

    public function rejected(): static
    {
        return $this->state(['status' => 'rejected']);
    }

    /**
     * @param  array<string, int>  $sizes
     * @return array{product_id: string, product_name: string, price: int, rate: float, sizes: array<string, int>}
     */
    private static function line(string $productId, string $name, int $priceSen, float $rate, array $sizes): array
    {
        return [
            'product_id' => $productId,
            'product_name' => $name,
            'price' => $priceSen,
            'rate' => $rate,
            'sizes' => [...['XS' => 0, 'S' => 0, 'M' => 0, 'L' => 0, 'XL' => 0, 'XXL' => 0], ...$sizes],
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $lines
     * @return array<string, mixed>
     */
    private static function pricing(array $lines): array
    {
        $items = [];
        $depositShare = 0.0;

        foreach ($lines as $line) {
            $quantity = array_sum($line['sizes']);
            $subtotal = $quantity * $line['price'];
            $depositShare += $subtotal * $line['rate'];
            $items[] = [
                'product_id' => $line['product_id'],
                'product_name' => $line['product_name'],
                'sizes' => $line['sizes'],
                'total_quantity' => $quantity,
                'deposit_rate' => $line['rate'],
                'base_price_sen' => $line['price'],
                'subtotal_sen' => $subtotal,
            ];
        }

        $total = array_sum(array_column($items, 'subtotal_sen'));
        $deposit = (int) round($depositShare);
        $first = $items[0];

        return [
            'product_id' => $first['product_id'],
            'product_name' => count($items) > 1 ? count($items).' Products' : $first['product_name'],
            'sizes' => $first['sizes'],
            'total_quantity' => array_sum(array_column($items, 'total_quantity')),
            'total_sen' => $total,
            'deposit_sen' => $deposit,
            'remaining_balance_sen' => $total - $deposit,
            'items' => $items,
        ];
    }
}
