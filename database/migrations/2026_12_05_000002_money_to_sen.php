<?php

use App\Models\Order;
use App\Models\Payment;
use App\Models\Product;
use App\Support\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Migrations\Migration;

/**
 * Money moves from ringgit floats to whole sen (RM 1.00 = 100). Existing values are
 * converted and the old fields are removed. Safe to run more than once.
 *
 * products.base_price         -> base_price_sen
 * orders.total, deposit, remaining_balance -> total_sen, deposit_sen, remaining_balance_sen
 * orders.items.*.base_price, subtotal      -> base_price_sen, subtotal_sen
 * payments.amount             -> amount_sen
 */
return new class extends Migration
{
    public function up(): void
    {
        Product::query()->get()->each(function (Product $product): void {
            $attributes = $product->getAttributes();

            if (! array_key_exists('base_price', $attributes)) {
                return;
            }

            $this->write($product, ['base_price_sen' => Money::toSen($attributes['base_price'])], ['base_price']);
        });

        Order::query()->get()->each(function (Order $order): void {
            $attributes = $order->getAttributes();
            $set = [];
            $unset = [];

            foreach (['total', 'deposit', 'remaining_balance'] as $field) {
                if (array_key_exists($field, $attributes)) {
                    $set["{$field}_sen"] = Money::toSen($attributes[$field]);
                    $unset[] = $field;
                }
            }

            $items = $attributes['items'] ?? null;
            $items = $items instanceof Traversable ? iterator_to_array($items) : $items;

            if (is_array($items)) {
                $converted = array_map(function ($item) {
                    $item = $item instanceof Traversable ? iterator_to_array($item) : (array) $item;

                    foreach (['base_price', 'subtotal'] as $field) {
                        if (array_key_exists($field, $item)) {
                            $item["{$field}_sen"] = Money::toSen($item[$field]);
                            unset($item[$field]);
                        }
                    }

                    return $item;
                }, array_values($items));

                if ($converted !== array_values($items)) {
                    $set['items'] = $converted;
                }
            }

            $this->write($order, $set, $unset);
        });

        Payment::query()->get()->each(function (Payment $payment): void {
            $attributes = $payment->getAttributes();

            if (! array_key_exists('amount', $attributes)) {
                return;
            }

            $this->write($payment, ['amount_sen' => Money::toSen($attributes['amount'])], ['amount']);
        });
    }

    public function down(): void
    {
        // Sen stay sen. The ringgit floats were the source of rounding drift.
    }

    /**
     * Written straight to the collection so no model hook or timestamp runs.
     *
     * @param  array<string, mixed>  $set
     * @param  array<int, string>  $unset
     */
    private function write(Model $model, array $set, array $unset): void
    {
        $update = [];

        if ($set !== []) {
            $update['$set'] = $set;
        }

        if ($unset !== []) {
            $update['$unset'] = array_fill_keys($unset, '');
        }

        if ($update !== []) {
            $model->newQuery()->whereKey($model->getKey())->toBase()->update($update);
        }
    }
};
