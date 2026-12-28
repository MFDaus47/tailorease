<?php

namespace App\Http\Controllers;

use App\Models\Design;
use App\Models\Order;
use App\Support\AiExport;
use App\Support\PlayerSheet;
use App\Support\StoredFile;
use App\Support\TeamList;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\HeaderUtils;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * The only way a browser gets a customer's design file. Each route checks who is asking
 * and sends the file with headers that stop it being run as a page.
 */
class FileController extends Controller
{
    /** The order column behind each key in /orders/{order}/files/{key}. */
    private const ORDER_KEYS = [
        'preview' => 'design_file_path',
        'source' => 'design_source_path',
        'print' => 'design_print_path',
        'layout' => 'design_layout_svg_path',
        'front' => 'design_front_path',
        'back' => 'design_back_path',
        'vector' => 'design_vector_path',
        'raster' => 'design_vector_raster_path',
    ];

    private const DESIGN_KEYS = [
        'preview' => 'preview_path',
        'print' => 'print_path',
    ];

    public function order(Request $request, Order $order, string $key): StreamedResponse
    {
        Gate::authorize('view', $order);

        if (str_starts_with($key, 'panel.')) {
            $path = null;

            foreach ((array) ($order->design_panels ?? []) as $panel) {
                if (($panel['id'] ?? null) === substr($key, 6)) {
                    $path = $panel['path'] ?? null;
                    break;
                }
            }
        } elseif (str_starts_with($key, 'dispatch.')) {
            $path = ((array) (((array) $order->dispatch_photos)[(int) substr($key, 9)] ?? []))['path'] ?? null;
        } else {
            $column = self::ORDER_KEYS[$key] ?? null;
            $path = $column ? $order->{$column} : null;
        }

        return $this->send($path);
    }

    /**
     * The file the shop prints from, an Illustrator-compatible .ai built from the stored layout.
     * It is made when asked for, so nothing extra is kept on disk.
     */
    public function ai(Order $order, AiExport $ai): Response|RedirectResponse
    {
        Gate::authorize('view', $order);

        $path = $this->layoutOf($order);
        $info = [(string) $order->number];

        foreach ((array) $order->items as $item) {
            $sizes = collect((array) ($item['sizes'] ?? []))
                ->filter(fn ($quantity) => (int) $quantity > 0)
                ->map(fn ($quantity, $size) => $size.'×'.(int) $quantity)
                ->implode(', ');
            $info[] = trim(($item['product_name'] ?? '').' '.$sizes);
        }

        return $this->sendAi($order->number.'-print.ai', fn () => $ai->build((string) StoredFile::disk()->get($path), $info, $this->originalOf($order)));
    }

    /**
     * The same print file with one player's name and number in it. `line` is the order line and `player` the row
     * on its team list, both counted from 0.
     */
    public function playerAi(Order $order, int $line, int $player, AiExport $ai): Response|RedirectResponse
    {
        Gate::authorize('view', $order);

        $path = $this->layoutOf($order);
        $item = array_values((array) $order->items)[$line] ?? null;
        $row = TeamList::of($item)[$player] ?? null;
        abort_if($item === null || $row === null, 404);

        $lettering = trim($row['name'].' '.$row['number']);
        $info = [$order->number.' - '.$lettering, trim(($item['product_name'] ?? '').' size '.$row['size']).', player '.($player + 1)];
        $name = Str::slug(implode(' ', [$order->number, $line + 1, str_pad((string) ($player + 1), 2, '0', STR_PAD_LEFT), $lettering, $row['size']]));

        return $this->sendAi($name.'.ai', function () use ($order, $path, $row, $info, $ai): string {
            $design = filled($order->design_id) ? Design::query()->find((string) $order->design_id) : null;
            // A design edited after the order was placed no longer describes this order's layout.
            $svg = PlayerSheet::build((string) StoredFile::disk()->get($path), $row, $design?->print_path === $path ? $design : null);

            return $ai->build($svg, $info, $this->originalOf($order));
        });
    }

    private function layoutOf(Order $order): string
    {
        $path = $order->design_layout_svg_path ?: $order->design_print_path;

        abort_unless(
            is_string($path) && $path !== '' && ! StoredFile::isLegacy($path) && StoredFile::disk()->exists($path),
            404,
        );

        return $path;
    }

    /** @param  \Closure(): string  $build */
    private function sendAi(string $filename, \Closure $build): Response|RedirectResponse
    {
        try {
            $bytes = $build();
        } catch (\RuntimeException $e) {
            Inertia::flash('toast', ['type' => 'error', 'message' => $e->getMessage()]);

            return back();
        }

        return response($bytes, 200, [
            'Content-Type' => 'application/octet-stream',
            'Content-Disposition' => HeaderUtils::makeDisposition(HeaderUtils::DISPOSITION_ATTACHMENT, $filename),
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    /** The full path of the customer's own file, when the order has one that can be read here. */
    private function originalOf(Order $order): ?string
    {
        $path = $order->design_vector_path;

        return is_string($path) && $path !== '' && ! StoredFile::isLegacy($path) && StoredFile::disk()->exists($path)
            ? StoredFile::disk()->path($path)
            : null;
    }

    public function design(Request $request, Design $design, string $key): StreamedResponse
    {
        Gate::authorize('view', $design);

        $column = self::DESIGN_KEYS[$key] ?? null;

        return $this->send($column ? $design->{$column} : null);
    }

    /**
     * A picture drawn from an uploaded vector file, before any order exists. It sits in a
     * folder named for the person who asked, and only they can read it back.
     */
    public function preview(Request $request, string $name): StreamedResponse
    {
        return $this->send('designs/previews/'.$request->user()->id.'/'.$name);
    }

    /** A picture placed in the studio. Kept under its owner's folder, so only the owner can ask for it. */
    public function designImage(Request $request, string $name): StreamedResponse
    {
        return $this->send('designs/images/'.$request->user()->id.'/'.$name);
    }

    private function send(mixed $path): StreamedResponse
    {
        abort_unless(
            is_string($path) && $path !== '' && ! StoredFile::isLegacy($path) && StoredFile::disk()->exists($path),
            404,
        );

        // Scripts in an SVG or a page renamed .png must not run, so the file is never shown as a document.
        $download = in_array(strtolower(pathinfo($path, PATHINFO_EXTENSION)), ['svg', 'pdf', 'ai', 'eps'], true);

        return StoredFile::disk()->response($path, basename($path), [
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => 'sandbox',
            'Cache-Control' => 'private, max-age=300',
        ], $download ? 'attachment' : 'inline');
    }
}
