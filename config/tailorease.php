<?php

return [
    // Everything is stored in UTC. People see, and rules count in, the shop's own time.
    'display_timezone' => env('SHOP_TIMEZONE', 'Asia/Kuala_Lumpur'),

    // How far ahead a due date may be, in days from the shop's today.
    'min_lead_days' => 5,
    'max_lead_days' => 180,

    // How long after production starts a customer may still ask to change quantities.
    'amendment_window_hours' => 48,

    // Printed on quotations, invoices and receipts, and shown on the privacy notice. Set these in .env before
    // going live. One that is empty is left out.
    'shop' => [
        'name' => env('SHOP_NAME', 'Tailor-Ease'),
        'ssm' => env('SHOP_SSM'),
        'address' => env('SHOP_ADDRESS'),
        'phone' => env('SHOP_PHONE'),
        'email' => env('SHOP_EMAIL'),
    ],
];
