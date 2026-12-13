<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Customer files used to sit under public/ and were stored as /storage/designs/x.png (or a
 * full http URL). They now live on the private disk and the database keeps designs/x.png.
 * Each file is moved, then its row is rewritten. A value that is already a plain path is
 * left alone, so this is safe to repeat. A file that is missing on disk still has its path
 * rewritten; the page then shows a broken picture, not a link to somewhere else.
 */
return new class extends Migration
{
    private const ORDER_FIELDS = [
        'design_file_path', 'design_source_path', 'design_print_path', 'design_front_path',
        'design_back_path', 'design_vector_path', 'design_vector_raster_path', 'design_layout_svg_path',
    ];

    private const DESIGN_FIELDS = ['preview_path', 'print_path'];

    public function up(): void
    {
        $mongo = DB::connection('mongodb');

        foreach ($mongo->table('orders')->get() as $row) {
            $row = (array) $row;
            $set = [];

            foreach (self::ORDER_FIELDS as $field) {
                $new = $this->move($row[$field] ?? null);

                if ($new !== null) {
                    $set[$field] = $new;
                }
            }

            $panels = $row['design_panels'] ?? null;

            if (is_iterable($panels)) {
                $rewritten = [];
                $changed = false;

                foreach ($panels as $panel) {
                    $panel = (array) $panel;
                    $new = $this->move($panel['path'] ?? null);

                    if ($new !== null) {
                        $panel['path'] = $new;
                        $changed = true;
                    }

                    $rewritten[] = $panel;
                }

                if ($changed) {
                    $set['design_panels'] = $rewritten;
                }
            }

            $this->save('orders', $row, $set);
        }

        foreach ($mongo->table('designs')->get() as $row) {
            $row = (array) $row;
            $set = [];

            foreach (self::DESIGN_FIELDS as $field) {
                $new = $this->move($row[$field] ?? null);

                if ($new !== null) {
                    $set[$field] = $new;
                }
            }

            $this->save('designs', $row, $set);
        }
    }

    public function down(): void
    {
        // Files are not put back under public/. Old /storage/ links stay readable only if they are restored from a backup.
    }

    /**
     * Moves the file a legacy value points at and returns its new path, or null when the value
     * is not a legacy path to something under designs/.
     */
    private function move(mixed $value): ?string
    {
        if (! is_string($value) || ! preg_match('#^(?:https?://[^/]+)?/storage/(designs/[^?\#]+)$#i', $value, $matches)) {
            return null;
        }

        $path = rawurldecode($matches[1]);

        if (str_contains($path, '..')) {
            return null;
        }

        $public = Storage::disk('public');
        $private = Storage::disk('local');

        if ($public->exists($path)) {
            if (! $private->exists($path)) {
                $private->put($path, (string) $public->get($path));
            }

            $public->delete($path);
        }

        return $path;
    }

    /**
     * @param  array<string, mixed>  $row
     * @param  array<string, mixed>  $set
     */
    private function save(string $table, array $row, array $set): void
    {
        // The query builder hands the document id back as "id".
        $id = $row['id'] ?? $row['_id'] ?? null;

        if ($set === [] || $id === null) {
            return;
        }

        DB::connection('mongodb')->table($table)->where('_id', $id)->update($set);
    }
};
