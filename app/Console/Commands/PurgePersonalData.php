<?php

namespace App\Console\Commands;

use App\Support\Privacy;
use Illuminate\Console\Command;

/** Run monthly: lets go of personal data once the retention rules say it is no longer needed. */
class PurgePersonalData extends Command
{
    protected $signature = 'privacy:purge';

    protected $description = 'Delete old notifications and anonymise customers whose last order is past the record period';

    public function handle(): int
    {
        $done = Privacy::purge();

        $this->info("{$done['notifications']} notification(s) deleted, {$done['accounts']} account(s) anonymised.");

        return self::SUCCESS;
    }
}
