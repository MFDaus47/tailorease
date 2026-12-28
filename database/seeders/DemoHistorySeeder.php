<?php

namespace Database\Seeders;

use App\Models\Order;
use App\Models\Payment;
use App\Models\Product;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Database\Seeder;
use MongoDB\BSON\UTCDateTime;
use RuntimeException;

/**
 * Adds past months of finished orders so the Reports page has a real history to show. It only adds records,
 * never edits or deletes any, and it refuses to run in production. Run it after DemoSeeder:
 * `php artisan db:seed --class=DemoHistorySeeder`.
 */
class DemoHistorySeeder extends Seeder
{
    /** [days ago the order was placed, customer, product index, sizes, name, final status] */
    private const ORDERS = [
        [168, 0, 0, ['M' => 6, 'L' => 6], 'Futsal Club Polo Batch 1', 'completed'],
        [155, 1, 2, ['S' => 4, 'M' => 8, 'L' => 4], 'Hari Sukan Tees', 'completed'],
        [141, 2, 1, ['M' => 10, 'L' => 8, 'XL' => 2], 'Retro Jersey Run', 'completed'],
        [126, 3, 0, ['M' => 5, 'L' => 5], 'Staff Uniform Polo', 'completed'],
        [112, 0, 4, ['M' => 8, 'L' => 8], 'Match Day V-Neck', 'completed'],
        [98, 1, 2, ['S' => 6, 'M' => 10, 'L' => 6], 'Gotong-royong Tees', 'completed'],
        [84, 2, 0, ['M' => 12, 'L' => 8], 'Debate Club Polo', 'completed'],
        [71, 3, 3, ['S' => 2, 'M' => 3, 'L' => 3], 'Muslimah Class Tops', 'completed'],
        [57, 0, 1, ['M' => 9, 'L' => 9], 'Alumni Dinner Jerseys', 'completed'],
        [44, 1, 4, ['M' => 7, 'L' => 7, 'XL' => 2], 'League Season Kit', 'completed'],
        [31, 2, 2, ['S' => 5, 'M' => 10, 'L' => 5], 'Orientation Week Tees', 'completed'],
        [22, 3, 0, ['M' => 8, 'L' => 6], 'Company Day Polo', 'completed'],
        [15, 0, 4, ['M' => 6, 'L' => 6], 'Charity Run V-Neck', 'completed'],
        [60, 1, 1, ['M' => 4, 'L' => 4], 'Retro Jersey Trial', 'rejected'],
    ];

    private const CUSTOMERS = [
        ['Nur Aisyah Rahman', 'aisyah.rahman@tailorease.test', '0123334441', 'UTHM Futsal Club'],
        ['Muhammad Hafiz Ismail', 'hafiz.ismail@tailorease.test', '0123334442', 'Kelab Debat FSKTM'],
        ['Siti Nabilah Azmi', 'nabilah.azmi@tailorease.test', '0123334443', 'Persatuan Alumni Batu Pahat'],
        ['Amirul Hakim Osman', 'amirul.osman@tailorease.test', '0123334444', 'Batu Pahat League'],
    ];

    public function run(): void
    {
        if (app()->isProduction()) {
            throw new RuntimeException('The demo history seeder will not run in production.');
        }

        $tailor = User::query()->where('email', 'tailor@tailorease.test')->first();
        $products = Product::query()->get()->values();

        if (! $tailor || $products->isEmpty()) {
            throw new RuntimeException('Run DemoSeeder (and the catalog seeder) first.');
        }

        $customers = array_map(function (array $c): User {
            $user = User::query()->firstOrNew(['email' => $c[1]]);
            $user->forceFill(['name' => $c[0], 'phone' => $c[2], 'organisation' => $c[3], 'role' => 'customer', 'password' => '12345678', 'email_verified_at' => now()])->save();

            return $user;
        }, self::CUSTOMERS);

        foreach (self::ORDERS as [$daysAgo, $who, $which, $sizes, $name, $final]) {
            $placed = now()->subDays($daysAgo)->setTime(10, 30);
            $order = Order::factory()
                ->forCustomer($customers[$who])
                ->forProduct($products[$which % $products->count()], $sizes)
                ->state(['order_name' => $name, 'status' => $final, 'due_date' => $placed->copy()->addDays(14)->toDateString(), 'created_at' => $placed, 'updated_at' => $placed->copy()->addDays(13)])
                ->create();

            $order->forceFill(['status_history' => $this->history($final, $placed, (string) $customers[$who]->id, (string) $tailor->id)])->save();

            if ($final !== 'completed') {
                continue;
            }

            Payment::factory()->create(['order_id' => (string) $order->id, 'amount_sen' => $order->deposit_sen, 'submitted_by' => (string) $customers[$who]->id, 'verified_by' => (string) $tailor->id, 'verified_at' => $placed->copy()->addDays(2), 'created_at' => $placed->copy()->addDays(2)]);
            Payment::factory()->balance()->create(['order_id' => (string) $order->id, 'amount_sen' => $order->remaining_balance_sen, 'submitted_by' => (string) $customers[$who]->id, 'verified_by' => (string) $tailor->id, 'verified_at' => $placed->copy()->addDays(12), 'created_at' => $placed->copy()->addDays(12)]);
        }
    }

    /** @return array<int, array<string, mixed>> */
    private function history(string $final, CarbonInterface $placed, string $customerId, string $tailorId): array
    {
        $path = explode(',', $final === 'rejected'
            ? 'pending,rejected'
            : 'pending,accepted,deposit_paid,in_production,quality_check,ready,completed');
        $entries = [];
        $previous = null;

        foreach ($path as $i => $status) {
            $entries[] = [
                'from' => $previous,
                'to' => $status,
                'at' => new UTCDateTime($placed->copy()->addDays($i * 2)->getTimestampMs()),
                'by_user_id' => $i === 0 ? $customerId : $tailorId,
                'by_role' => $i === 0 ? 'customer' : 'tailor',
                'note' => null,
            ];
            $previous = $status;
        }

        return $entries;
    }
}
