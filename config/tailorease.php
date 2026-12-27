<?php

return [
    // Everything is stored in UTC. People see, and rules count in, the shop's own time.
    'display_timezone' => env('SHOP_TIMEZONE', 'Asia/Kuala_Lumpur'),

    // How far ahead a due date may be, in days from the shop's today.
    'min_lead_days' => 5,
    'max_lead_days' => 180,

    // How long after production starts a customer may still ask to change quantities.
    'amendment_window_hours' => 48,

    // Printed on quotations, invoices and receipts. Set these in .env before going live.
    'shop' => [
        'name' => env('SHOP_NAME', 'Tailor-Ease'),
        'ssm' => env('SHOP_SSM', 'Set SHOP_SSM'),
        'address' => env('SHOP_ADDRESS', 'Set SHOP_ADDRESS'),
        'phone' => env('SHOP_PHONE', 'Set SHOP_PHONE'),
        'email' => env('SHOP_EMAIL', 'Set SHOP_EMAIL'),
    ],
];
