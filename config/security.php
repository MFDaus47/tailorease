<?php

return [
    /*
    | The Content-Security-Policy is sent as report-only until it has been checked in a real
    | browser on the real site (designer, 3D viewer, uploads). Set CSP_ENFORCE=true to enforce it.
    */
    'csp_enforce' => env('CSP_ENFORCE', false),

    // Where Vite serves assets while developing. Only used outside production.
    'vite_dev_origins' => ['http://localhost:5173', 'http://127.0.0.1:5173'],
];
