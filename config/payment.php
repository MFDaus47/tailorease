<?php

/*
|--------------------------------------------------------------------------
| How customers pay
|--------------------------------------------------------------------------
|
| Customers pay the tailor directly and submit the reference. A tailor then
| checks the money arrived and verifies the payment. These details are shown on
| the checkout page, so set them in .env before going live.
|
*/

return [

    'methods' => ['bank_transfer', 'duitnow', 'cash'],

    'instructions' => [
        'bank_name' => env('PAYMENT_BANK_NAME', 'Set PAYMENT_BANK_NAME'),
        'account_name' => env('PAYMENT_ACCOUNT_NAME', 'Set PAYMENT_ACCOUNT_NAME'),
        'account_number' => env('PAYMENT_ACCOUNT_NUMBER', 'Set PAYMENT_ACCOUNT_NUMBER'),
        'duitnow_id' => env('PAYMENT_DUITNOW_ID', 'Set PAYMENT_DUITNOW_ID'),
    ],

    'receipt_max_kb' => 5120,

    // CHIP Collect (chip-in.asia), paid online and confirmed by CHIP. Off until both keys are set.
    'chip' => [
        'brand_id' => env('CHIP_BRAND_ID'),
        'secret_key' => env('CHIP_SECRET_KEY'),
        'base_url' => env('CHIP_BASE_URL', 'https://gate.chip-in.asia/api/v1'),
        // How long a customer has to finish paying before CHIP expires the purchase.
        'expires_minutes' => 30,
    ],

];
