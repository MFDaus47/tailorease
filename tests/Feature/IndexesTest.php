<?php

use Illuminate\Support\Facades\DB;

function indexKeys(string $collection): array
{
    return collect(iterator_to_array(DB::connection('mongodb')->getCollection($collection)->listIndexes()))
        ->map(fn ($index) => json_encode((array) $index['key']))
        ->all();
}

test('every list the app reads has an index that matches its filter and sort', function (string $collection, array $key) {
    expect(indexKeys($collection))->toContain(json_encode($key));
})->with([
    'orders by status, newest first' => ['orders', ['status' => 1, 'created_at' => -1]],
    "a customer's orders, newest first" => ['orders', ['customer_id' => 1, 'created_at' => -1]],
    'orders by due date' => ['orders', ['due_date' => 1]],
    "an order's messages in order" => ['messages', ['order_id' => 1, 'created_at' => 1]],
    "a user's notifications, newest first" => ['notifications', ['user_id' => 1, 'audience' => 1, 'created_at' => -1]],
    "a user's unread count" => ['notifications', ['user_id' => 1, 'audience' => 1, 'read' => 1]],
    'products on sale by name' => ['products', ['available' => 1, 'name' => 1]],
]);

test('orders can be searched by number, name and product with a text index', function () {
    $text = collect(iterator_to_array(DB::connection('mongodb')->getCollection('orders')->listIndexes()))
        ->first(fn ($index) => isset($index['weights']));

    expect($text)->not->toBeNull()
        ->and(array_keys((array) $text['weights']))->toEqualCanonicalizing(['number', 'order_name', 'product_name']);
});

test('the notification bell query is answered from an index', function () {
    $plan = DB::connection('mongodb')->getDatabase()->command([
        'explain' => ['find' => 'notifications', 'filter' => ['user_id' => 'x', 'audience' => 'customer'], 'sort' => ['created_at' => -1]],
        'verbosity' => 'queryPlanner',
    ])->toArray()[0];

    expect(json_encode($plan))->toContain('IXSCAN')->not->toContain('COLLSCAN');
});

test('the order lists are answered from an index', function (string $collection, array $filter, array $sort) {
    $plan = DB::connection('mongodb')->getDatabase()->command([
        'explain' => ['find' => $collection, 'filter' => $filter, 'sort' => $sort],
        'verbosity' => 'queryPlanner',
    ])->toArray()[0];

    expect(json_encode($plan))->toContain('IXSCAN')->not->toContain('COLLSCAN');
})->with([
    'status list' => ['orders', ['status' => 'pending'], ['created_at' => -1]],
    'my orders' => ['orders', ['customer_id' => 'x'], ['created_at' => -1]],
    'messages' => ['messages', ['order_id' => 'x'], ['created_at' => 1]],
    'products on sale' => ['products', ['available' => true], ['name' => 1]],
]);
