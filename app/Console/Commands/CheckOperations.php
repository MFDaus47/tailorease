<?php

namespace App\Console\Commands;

use App\Notifications\OpsAlert;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;

/**
 * Run hourly: tells a person when something has quietly gone wrong. Today that is a job that
 * failed (usually an email that never went out); the backup check joins it with the backups.
 */
class CheckOperations extends Command
{
    protected $signature = 'ops:check';

    protected $description = 'Log and email an alert when failed jobs are waiting';

    public function handle(): int
    {
        $problems = [];
        $failed = DB::connection('mongodb')->table('failed_jobs')->count();

        if ($failed > 0) {
            $problems[] = "{$failed} failed job(s) are waiting. See `php artisan queue:failed`.";
        }

        foreach ($problems as $problem) {
            Log::critical($problem);
            $this->error($problem);
        }

        $email = (string) config('tailorease.shop.email');

        if ($problems !== [] && filter_var($email, FILTER_VALIDATE_EMAIL)) {
            Notification::route('mail', $email)->notify(new OpsAlert($problems));
        }

        return self::SUCCESS;
    }
}
