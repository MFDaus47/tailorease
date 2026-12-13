<?php

use App\Notifications\OpsAlert;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    Storage::fake('backups');
    config(['backup.enabled' => true, 'backup.disk' => 'backups', 'tailorease.shop.email' => 'owner@shop.example']);
    Carbon::setTestNow('2027-03-10 19:00:00 UTC'); // 03:00 on the 11th in Malaysia
});
afterEach(fn () => Carbon::setTestNow());

/** A process that "works" by writing the file the real tool would have written. */
function fakeTools(bool $dumpFails = false): void
{
    Process::fake(function ($process) use ($dumpFails) {
        $command = is_array($process->command) ? $process->command : [$process->command];
        $joined = implode(' ', $command);

        if ($dumpFails && str_contains($joined, 'mongodump')) {
            return Process::result(output: '', errorOutput: 'auth failed', exitCode: 1);
        }

        if (preg_match('/--archive=(\S+)/', $joined, $m)) {
            file_put_contents($m[1], 'dump');
        } elseif ($command[0] === 'tar') {
            file_put_contents($command[2], 'files');
        }

        return Process::result('ok');
    });
}

test('a backup dumps the database, archives the files and stores both under the date', function () {
    fakeTools();

    $this->artisan('backup:run')->assertSuccessful();

    Storage::disk('backups')->assertExists('backups/2027-03-11/database.archive.gz');
    Storage::disk('backups')->assertExists('backups/2027-03-11/files.tar.gz');
    Process::assertRan(fn ($p) => str_contains(implode(' ', (array) $p->command), 'mongodump'));
    expect(Cache::get('backup.last_success'))->not->toBeNull();
});

test('a failed dump is reported, stores nothing and does not count as a success', function () {
    fakeTools(dumpFails: true);
    Log::spy();

    $this->artisan('backup:run')->assertFailed();

    Storage::disk('backups')->assertDirectoryEmpty('backups');
    Log::shouldHaveReceived('critical')->once();
    expect(Cache::get('backup.last_success'))->toBeNull();
});

test('fourteen daily copies and eight Sunday copies are kept, nothing else', function () {
    fakeTools();
    $disk = Storage::disk('backups');
    // 120 days of history, one folder per day, ending the day before the backup runs
    foreach (range(1, 120) as $daysAgo) {
        $disk->put('backups/'.Carbon::parse('2027-03-11')->subDays($daysAgo)->toDateString().'/files.tar.gz', 'x');
    }

    $this->artisan('backup:run')->assertSuccessful();

    $kept = collect($disk->directories('backups'))->map(fn ($d) => basename($d));
    $daily = $kept->filter(fn ($d) => Carbon::parse($d)->gte(Carbon::parse('2027-02-26')));
    $weekly = $kept->reject(fn ($d) => Carbon::parse($d)->gte(Carbon::parse('2027-02-26')));

    expect($daily)->toHaveCount(14)
        ->and($weekly)->toHaveCount(8)
        ->and($weekly->every(fn ($d) => Carbon::parse($d)->isSunday()))->toBeTrue();
});

test('the alert check complains when no backup has succeeded for a day and a half', function () {
    Notification::fake();
    Log::spy();

    $this->artisan('ops:check')->assertSuccessful();
    Log::shouldHaveReceived('critical')->once()->with(Mockery::on(fn ($m) => str_contains($m, 'backup')));
    Notification::assertSentOnDemand(OpsAlert::class);

});

test('the alert check is quiet after a recent backup', function () {
    Notification::fake();
    Log::spy();
    Cache::put('backup.last_success', now()->subHours(3));

    $this->artisan('ops:check')->assertSuccessful();

    Log::shouldNotHaveReceived('critical');
    Notification::assertNothingSent();
});

test('backups are off unless switched on, and run nightly', function () {
    config(['backup.enabled' => false]);
    Notification::fake();
    $this->artisan('ops:check')->assertSuccessful();
    Notification::assertNothingSent();

    $event = collect(Schedule::events())->first(fn ($e) => str_contains((string) $e->command, 'backup:run'));
    expect($event->expression)->toBe('30 2 * * *');
});
