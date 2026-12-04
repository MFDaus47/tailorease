<?php

use App\Models\Sticker;
use App\Support\SvgSanitizer;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Storage;

/**
 * SVGs saved before sanitising existed: sticker markup and the layout files under
 * designs/. Each is cleaned in place; one that is not an SVG at all is left alone for
 * a person to look at. Cleaning a clean file changes nothing, so this is safe to repeat.
 */
return new class extends Migration
{
    public function up(): void
    {
        Sticker::query()->get()->each(function (Sticker $sticker): void {
            $clean = SvgSanitizer::inline((string) $sticker->svg);

            if ($clean !== null && $clean !== $sticker->svg) {
                $sticker->newQuery()->whereKey($sticker->getKey())->toBase()->update(['$set' => ['svg' => $clean]]);
            }
        });

        $disk = Storage::disk('public');

        foreach ($disk->allFiles('designs') as $path) {
            if (! str_ends_with(strtolower($path), '.svg')) {
                continue;
            }

            $clean = SvgSanitizer::clean((string) $disk->get($path));

            if ($clean !== null && $clean !== $disk->get($path)) {
                $disk->put($path, $clean);
            }
        }
    }

    public function down(): void
    {
        // A cleaned file cannot be dirtied again.
    }
};
