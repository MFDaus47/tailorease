<?php

namespace App\Console\Commands;

use App\Support\OrphanedFiles;
use Illuminate\Console\Command;

/** Run nightly: frees the disk of previews and replaced files that no order or design uses. */
class PruneFiles extends Command
{
    protected $signature = 'files:prune
        {--hours=24 : Only files older than this many hours are removed}
        {--dry-run : List what would be removed without removing it}';

    protected $description = 'Delete customer files that no order or design points to';

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $found = OrphanedFiles::prune(max(1, (int) $this->option('hours')), $dryRun);

        foreach ($found as $path) {
            $this->line($path);
        }

        $this->info(count($found).' file(s) '.($dryRun ? 'would be removed.' : 'removed.'));

        return self::SUCCESS;
    }
}
