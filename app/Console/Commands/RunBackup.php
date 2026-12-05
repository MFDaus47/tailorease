<?php

namespace App\Console\Commands;

use App\Support\Backups;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

/** Run nightly: a database dump and an archive of the uploaded files, stored off the server. */
class RunBackup extends Command
{
    protected $signature = 'backup:run';

    protected $description = 'Dump the database, archive uploaded files and store both on the backup disk';

    public function handle(): int
    {
        $work = sys_get_temp_dir().'/backup-'.Str::random(8);
        mkdir($work);

        try {
            $this->run_(['mongodump', '--uri='.config('database.connections.mongodb.dsn'), '--db='.config('database.connections.mongodb.database'), '--archive='.$work.'/database.archive.gz', '--gzip']);
            $this->run_(['tar', '-czf', $work.'/files.tar.gz', '-C', storage_path('app'), 'private', 'public']);

            $disk = Storage::disk((string) config('backup.disk'));
            $folder = 'backups/'.now(config('tailorease.display_timezone'))->toDateString();

            foreach (['database.archive.gz', 'files.tar.gz'] as $file) {
                $stream = fopen($work.'/'.$file, 'r') ?: throw new \RuntimeException("Could not read {$file}.");
                $disk->writeStream($folder.'/'.$file, $stream);
                fclose($stream);
            }

            Backups::prune($disk, (int) config('backup.keep_daily'), (int) config('backup.keep_weekly'));
            Cache::forever('backup.last_success', now());
            Log::info('backup.done', ['folder' => $folder]);
            $this->info("Backup stored in {$folder}.");

            return self::SUCCESS;
        } catch (Throwable $e) {
            Log::critical('The backup failed: '.$e->getMessage());
            $this->error('The backup failed: '.$e->getMessage());

            return self::FAILURE;
        } finally {
            array_map('unlink', glob($work.'/*') ?: []);
            @rmdir($work);
        }
    }

    /** @param list<string> $command */
    private function run_(array $command): void
    {
        $result = Process::timeout(1800)->run($command);

        if ($result->failed()) {
            // The command line holds the database password, so only the tool's own message is kept.
            throw new \RuntimeException($command[0].' exited with '.$result->exitCode().': '.trim($result->errorOutput()));
        }
    }
}
