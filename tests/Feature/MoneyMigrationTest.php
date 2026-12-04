<?php

use Illuminate\Support\Facades\DB;

test('the migration moves money to whole sen and removes the old fields', function () {
    $mongo = DB::connection('mongodb');

    $mongo->table('products')->insert(['name' => 'Tee', 'base_price' => 35, 'deposit_rate' => 0.5, 'available' => true]);
    $mongo->table('products')->insert(['name' => 'Cheap', 'base_price' => '32.5', 'deposit_rate' => 0.5, 'available' => true]);
    $mongo->table('orders')->insert([
        'number' => 'TE-9001',
        'total' => '140',
        'deposit' => 70.0,
        'remaining_balance' => 70.0,
        'total_quantity' => 4,
        'items' => [
            ['product_id' => 'p1', 'product_name' => 'Tee', 'sizes' => ['M' => 4], 'total_quantity' => 4, 'base_price' => 35.0, 'subtotal' => 140.0],
            ['product_id' => 'p2', 'product_name' => 'Cheap', 'sizes' => ['L' => 1], 'total_quantity' => 1, 'base_price' => 32.5, 'subtotal' => 32.5],
        ],
    ]);
    $mongo->table('payments')->insert(['order_id' => 'o1', 'amount' => 70.0, 'kind' => 'deposit']);

    $migration = require database_path('migrations/2026_12_05_000002_money_to_sen.php');
    $migration->up();
    $migration->up(); // safe to run again

    $order = rawRow('orders');

    expect($order['total_sen'])->toBe(14000)
        ->and($order['deposit_sen'])->toBe(7000)
        ->and($order['remaining_balance_sen'])->toBe(7000)
        ->and($order)->not->toHaveKeys(['total', 'deposit', 'remaining_balance'])
        ->and($order['items'][0])->toMatchArray(['base_price_sen' => 3500, 'subtotal_sen' => 14000])
        ->and($order['items'][1])->toMatchArray(['base_price_sen' => 3250, 'subtotal_sen' => 3250])
        ->and($order['items'][0])->not->toHaveKeys(['base_price', 'subtotal']);

    $products = $mongo->table('products')->orderBy('name')->get()->map(fn ($p) => (array) $p)->all();

    expect($products[0])->toMatchArray(['name' => 'Cheap', 'base_price_sen' => 3250])
        ->and($products[0])->not->toHaveKey('base_price')
        ->and($products[1])->toMatchArray(['name' => 'Tee', 'base_price_sen' => 3500]);

    $payment = rawRow('payments');

    expect($payment['amount_sen'])->toBe(7000)->and($payment)->not->toHaveKey('amount');
});
