<?php

return [
    // Off by default so a dev machine or a test run never dumps anything.
    'enabled' => (bool) env('BACKUP_ENABLED', false),

    // A disk in config/filesystems.php. Production points it at a bucket on another provider.
    'disk' => env('BACKUP_DISK', 'backups'),

    'keep_daily' => 14,
    'keep_weekly' => 8,

    // ops:check complains when the last success is older than this.
    'alert_after_hours' => 36,
];
