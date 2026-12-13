<?php

use App\Models\Design;
use App\Models\Order;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Storage;

/** Puts a file on a disk and makes it look like it was written $hoursAgo hours ago. */
function aged(string $disk, string $path, int $hoursAgo, string $contents = 'bytes'): string
{
    Storage::disk($disk)->put($path, $contents);
    touch(Storage::disk($disk)->path($path), time() - $hoursAgo * 3600);

    return $path;
}

test('previews nobody ordered are removed after a day', function () {
    $old = collect(range(1, 10))->map(fn ($i) => aged('local', "designs/previews/u1/{$i}.png", 30));
    $fresh = aged('local', 'designs/previews/u1/fresh.png', 1);

    $this->artisan('files:prune')->assertSuccessful();

    $old->each(fn ($path) => Storage::disk('local')->assertMissing($path));
    Storage::disk('local')->assertExists($fresh);
});

test('a file an order or a design still points to is kept, however old', function () {
    $file = aged('local', 'designs/a.png', 90);
    $source = aged('local', 'designs/b.svg', 90);
    $panel = aged('local', 'designs/c.svg', 90);
    $preview = aged('local', 'designs/d.png', 90);
    $print = aged('local', 'designs/e.svg', 90);
    $raster = aged('local', 'designs/f.png', 90);
    $orphan = aged('local', 'designs/g.png', 90);

    Order::factory()->create([
        'design_file_path' => $file,
        'design_vector_path' => $source,
        'design_vector_raster_path' => $raster,
        'design_panels' => [['id' => 'front', 'label' => 'Front', 'path' => $panel]],
    ]);
    Design::query()->create(['user_id' => 'u', 'name' => 'x', 'product_type' => 'shirt', 'shirt_color' => '#fff', 'preview_path' => $preview, 'print_path' => $print]);

    $this->artisan('files:prune')->assertSuccessful();

    foreach ([$file, $source, $panel, $preview, $print, $raster] as $path) {
        Storage::disk('local')->assertExists($path);
    }
    Storage::disk('local')->assertMissing($orphan);
});

test('a replaced file is removed once nothing points to it', function () {
    $old = aged('local', 'designs/old.png', 48);
    $order = Order::factory()->create(['design_file_path' => $old]);
    $replacement = aged('local', 'designs/new.png', 48);

    $order->update(['design_file_path' => $replacement]);
    $this->artisan('files:prune')->assertSuccessful();

    Storage::disk('local')->assertMissing($old);
    Storage::disk('local')->assertExists($replacement);
});

test('files saved before uploads went private are pruned the same way', function () {
    $kept = aged('public', 'designs/kept.png', 90);
    $empty = aged('public', 'designs/empty.png', 90, '');
    $orphan = aged('public', 'designs/orphan.png', 90);
    Order::factory()->create(['design_file_path' => '/storage/'.$kept]);

    $this->artisan('files:prune')->assertSuccessful();

    Storage::disk('public')->assertExists($kept);
    Storage::disk('public')->assertMissing($orphan);
    Storage::disk('public')->assertMissing($empty);
});

test('a dry run only reports, and nothing outside designs is touched', function () {
    $orphan = aged('local', 'designs/o.png', 90);
    $receipt = aged('local', 'receipts/r.pdf', 90);

    $this->artisan('files:prune --dry-run')->expectsOutputToContain('1')->assertSuccessful();

    Storage::disk('local')->assertExists($orphan);

    $this->artisan('files:prune')->assertSuccessful();
    Storage::disk('local')->assertMissing($orphan);
    Storage::disk('local')->assertExists($receipt);
});

test('the prune runs every night', function () {
    $event = collect(Schedule::events())->first(fn ($e) => str_contains((string) $e->command, 'files:prune'));

    expect($event)->not->toBeNull()->and($event->expression)->toBe('0 3 * * *');
});
