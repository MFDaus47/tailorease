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

];
