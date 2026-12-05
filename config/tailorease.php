<?php

return [
    // Everything is stored in UTC. People see, and rules count in, the shop's own time.
    'display_timezone' => env('SHOP_TIMEZONE', 'Asia/Kuala_Lumpur'),

    // How far ahead a due date may be, in days from the shop's today.
    'min_lead_days' => 5,
    'max_lead_days' => 180,
];
