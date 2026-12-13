<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Nightly, in the small hours of Malaysian time, when the shop is closed.
Schedule::command('files:prune')->dailyAt('03:00')->timezone('Asia/Kuala_Lumpur');
Schedule::command('privacy:purge')->monthlyOn(1, '03:30')->timezone('Asia/Kuala_Lumpur');
Schedule::command('ops:check')->hourly();
Schedule::command('chip:sync')->everyFiveMinutes();
Schedule::command('backup:run')->dailyAt('02:30')->timezone('Asia/Kuala_Lumpur');
