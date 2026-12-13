<?php

namespace App\Console\Commands;

use App\Notifications\OpsAlert;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;

/**
 * Run hourly: tells a person when something has quietly gone wrong. Today that is a job that
 * failed (usually an email that never went out), or the nightly backup has not succeeded.
 */
class CheckOperations extends Command
{
    protected $signature = 'ops:check';

    protected $description = 'Log and email an alert when failed jobs are waiting or the backups have stopped';

    public function handle(): int
    {
        $problems = [];
        $failed = DB::connection('mongodb')->table('failed_jobs')->count();

        if ($failed > 0) {
            $problems[] = "{$failed} failed job(s) are waiting. See `php artisan queue:failed`.";
        }

        if (config('backup.enabled')) {
            $last = Cache::get('backup.last_success');

            if ($last === null || Carbon::parse($last)->lt(now()->subHours((int) config('backup.alert_after_hours')))) {
                $problems[] = 'No backup has succeeded in the last '.config('backup.alert_after_hours').' hours. Run `php artisan backup:run` and read the log.';
            }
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
