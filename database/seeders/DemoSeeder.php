<?php

namespace Database\Seeders;

use App\Models\Message;
use App\Models\Order;
use App\Models\Payment;
use App\Models\Product;
use App\Models\User;
use Illuminate\Database\Seeder;
use RuntimeException;

/**
 * Two accounts with a known password, so a developer can sign in, plus one demo order in each
 * stage so no list screen is empty. This must never run on a real server: use
 * `php artisan tailor:create` there.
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

        $this->orders(
            User::query()->where('email', 'customer@tailorease.test')->firstOrFail(),
            User::query()->where('email', 'tailor@tailorease.test')->firstOrFail(),
        );
    }

    /** One order per stage for the demo customer, priced from the real catalog. Skipped once they have any. */
    private function orders(User $customer, User $tailor): void
    {
        $products = Product::query()->get();

        if ($products->isEmpty() || Order::query()->where('customer_id', (string) $customer->id)->exists()) {
            return;
        }

        $paid = ['deposit_paid', 'in_production', 'quality_check', 'ready', 'completed'];

        foreach (['pending', 'accepted', ...$paid, 'rejected'] as $i => $status) {
            $order = Order::factory()
                ->forCustomer($customer)
                ->forProduct($products[$i % $products->count()], ['M' => 4, 'L' => 6])
                ->state([
                    'status' => $status,
                    'order_name' => 'Demo order: '.str_replace('_', ' ', $status),
                    'due_date' => now()->addDays(10 + $i * 3)->toDateString(),
                ])
                ->create();

            $deposit = (int) round($order->total_sen * 0.5);

            if (in_array($status, $paid, true)) {
                Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => $deposit, 'submitted_by' => (string) $customer->id, 'verified_by' => (string) $tailor->id]);
            }

            if ($status === 'completed') {
                Payment::factory()->balance()->create(['order_id' => (string) $order->id, 'amount_sen' => $order->total_sen - $deposit, 'submitted_by' => (string) $customer->id, 'verified_by' => (string) $tailor->id]);
            }

            if ($status === 'in_production') {
                Message::factory()->create(['order_id' => (string) $order->id, 'user_id' => (string) $customer->id, 'body' => 'Hi, could you confirm the sleeve length?']);
                Message::factory()->fromTailor()->create(['order_id' => (string) $order->id, 'user_id' => (string) $tailor->id, 'body' => 'Confirmed, the sleeves are as in the design.']);
            }
        }
    }
}
