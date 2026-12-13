<?php

namespace App\Support;

use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Support\Carbon;

/** Which dated backup folders stay: the newest days, plus one Sunday copy per week for a while. */
class Backups
{
    /** @return list<string> the folders that were deleted */
    public static function prune(Filesystem $disk, int $keepDaily, int $keepWeekly): array
    {
        $dates = collect($disk->directories('backups'))
            ->map(fn (string $dir) => basename($dir))
            ->filter(fn (string $name) => preg_match('/^\d{4}-\d{2}-\d{2}$/', $name) === 1)
            ->sortDesc()
            ->values();

        $daily = $dates->take($keepDaily);
        $weekly = $dates->diff($daily)->filter(fn (string $name) => Carbon::parse($name)->isSunday())->take($keepWeekly);
        $delete = array_values($dates->diff($daily)->diff($weekly)->all());

        foreach ($delete as $name) {
            $disk->deleteDirectory('backups/'.$name);
        }

        return $delete;
    }
}
