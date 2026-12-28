<?php

namespace App\Support;

use App\Models\Design;
use App\Models\Order;
use Illuminate\Support\Facades\Storage;

/**
 * Finds customer files that nothing points to any more: previews drawn and never ordered,
 * pictures an edit replaced, saves of a design that were overwritten. A file is only a
 * candidate once it is old enough that nobody can still be about to use it.
 */
class OrphanedFiles
{
    /** Where customer files are kept, on the private disk and on the public one they used to be on. */
    private const DIRECTORY = 'designs';

    private const ORDER_PATHS = [
        'design_file_path', 'design_source_path', 'design_print_path', 'design_front_path', 'design_back_path',
        'design_vector_path', 'design_vector_raster_path', 'design_layout_svg_path',
    ];

    /**
     * Deletes (or, with $dryRun, only counts) every unreferenced file older than $hours.
     *
     * @return list<string> the paths, as "disk:path"
     */
    public static function prune(int $hours, bool $dryRun = false): array
    {
        $referenced = self::referenced();
        $cutoff = time() - $hours * 3600;
        $found = [];

        // A file saved before uploads went private is pointed to by its /storage/ address.
        foreach (['local' => '', 'public' => '/storage/'] as $name => $urlPrefix) {
            $disk = Storage::disk($name);

            foreach ($disk->allFiles(self::DIRECTORY) as $path) {
                if (isset($referenced[$urlPrefix.$path])) {
                    continue;
                }

                if ($disk->lastModified($path) > $cutoff) {
                    continue;
                }

                $found[] = $name.':'.$path;

                if (! $dryRun) {
                    $disk->delete($path);
                }
            }
        }

        return $found;
    }

    /**
     * Every path any order or design holds, as a set.
     *
     * @return array<string, true>
     */
    private static function referenced(): array
    {
        $set = [];
        $add = function (mixed $value) use (&$set): void {
            if (is_string($value) && $value !== '') {
                $set[$value] = true;
            }
        };

        foreach (Order::query()->select([...self::ORDER_PATHS, 'design_panels'])->cursor() as $order) {
            foreach (self::ORDER_PATHS as $field) {
                $add($order->getAttribute($field));
            }

            foreach ((array) $order->getAttribute('design_panels') as $panel) {
                $add(((array) $panel)['path'] ?? null);
            }
        }

        foreach (Design::query()->select(['user_id', 'preview_path', 'print_path', 'original_path', 'elements'])->cursor() as $design) {
            $add($design->preview_path);
            $add($design->print_path);
            $add($design->original_path);

            // A picture in the studio is kept under its owner's folder and named in the element.
            foreach ((array) $design->elements as $element) {
                $src = is_array($element) ? ($element['src'] ?? null) : null;

                if (is_string($src) && str_starts_with($src, '/designs/images/')) {
                    $add('designs/images/'.$design->user_id.'/'.basename($src));
                }
            }
        }

        return $set;
    }
}
