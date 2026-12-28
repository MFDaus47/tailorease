<?php

namespace App\Http\Controllers;

use App\Models\Design;
use App\Models\Order;
use App\Models\Sticker;
use App\Support\StoredFile;
use App\Support\SvgSanitizer;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class DesignController extends Controller
{
    public function editor(Request $request): Response
    {
        $design = $this->findReadable($request, $request->query('design'));

        $stickers = Sticker::query()
            ->where('active', true)
            ->orderBy('category')
            ->orderBy('name')
            ->get()
            ->map(fn (Sticker $sticker) => ProductController::presentSticker($sticker))
            ->all();

        return Inertia::render('DesignerPage', [
            'stickers' => $stickers,
            'design' => $design ? self::present($design) : null,
            'returnTo' => $this->safeReturn($request->query('return')),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        if (is_array($request->input('elements'))) {
            $request->merge(['elements' => self::withoutEmptyText($request->input('elements'))]);
        }

        $data = $request->validate([
            'id' => ['nullable', 'string'],
            'name' => ['required', 'string', 'max:255'],
            'product_type' => ['required', 'string', 'max:50'],
            'shirt_color' => ['required', 'string', 'max:20'],
            // Sleeve and collar colours when they differ from the body; a part left out wears the body colour.
            'part_colors' => ['nullable', 'array:sleeves,collar'],
            'part_colors.*' => ['string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'elements' => ['required', 'array', 'max:500'],
            'production' => ['nullable', 'array'],
            'preview' => ['required', 'string', 'max:4400000'],
            'preview_layout' => ['nullable', 'string', 'in:full,sheet'],
            'print_svg' => ['nullable', 'string', 'max:12000000'],
            // The file the imported artwork came from: one just uploaded, by name, or the one on the order.
            'original' => ['nullable', 'string', 'regex:/^(order|[0-9a-f-]{36}\.(ai|pdf|eps|svg))$/'],
            'order_id' => ['nullable', 'string', function (string $attribute, mixed $value, \Closure $fail) use ($request): void {
                // A design can only be tagged to an order its owner placed.
                $order = is_string($value) && $value !== '' ? Order::query()->find($value) : null;

                if (! $order || (string) $order->customer_id !== (string) $request->user()->id) {
                    $fail('That order is not yours.');
                }
            }],
            'return' => ['nullable', 'string'],
        ]);

        $previewPath = $this->storePreview($data['preview']);
        $userId = (string) $request->user()->id;
        $design = null;

        if (! empty($data['id'])) {
            $design = Design::query()->find((string) $data['id']);

            if ($design) {
                Gate::authorize('update', $design);
            }
        }

        $original = $this->original($data, $design, $userId);

        $payload = [
            'user_id' => $design?->user_id ?: $userId,
            'order_id' => $data['order_id'] ?? $design?->order_id,
            'name' => $data['name'],
            'product_type' => $data['product_type'],
            'shirt_color' => $data['shirt_color'],
            'part_colors' => $data['part_colors'] ?? null,
            'elements' => $this->moveImagesToFiles(
                $original === null ? $this->withoutOrigins($data['elements']) : $data['elements'],
                (string) ($design?->user_id ?: $userId),
            ),
            'production' => $data['production'] ?? $design?->production,
            'preview_path' => $previewPath,
            'preview_layout' => ($data['preview_layout'] ?? null) === 'sheet' ? 'sheet' : ($design?->preview_layout ?: 'full'),
            // A layout that was not sent is dropped, never kept: an old one would print an older design.
            'print_path' => $this->storeSvg($data['print_svg'] ?? null),
            'original_path' => $original,
        ];

        if ($design) {
            $design->update($payload);
        } else {
            $design = Design::create($payload);
        }

        $return = $this->safeReturn($data['return'] ?? null);
        $separator = str_contains($return, '?') ? '&' : '?';

        return redirect($return.$separator.'design='.$design->id)
            ->with('success', 'Design saved.');
    }

    /**
     * @return array<string, mixed>
     */
    public static function present(Design $design): array
    {
        return [
            'id' => (string) $design->id,
            'name' => (string) $design->name,
            'productType' => (string) $design->product_type,
            'shirtColor' => (string) $design->shirt_color,
            'partColors' => (object) ($design->part_colors ?? []),
            'elements' => self::withoutEmptyText($design->elements ?? []),
            'production' => $design->production ?? null,
            'preview' => (string) StoredFile::designUrl((string) $design->id, 'preview', $design->preview_path),
            'previewLayout' => $design->preview_layout === 'sheet' ? 'sheet' : 'full',
            'orderId' => $design->order_id ? (string) $design->order_id : null,
        ];
    }

    /**
     * An emptied text box prints nothing, so it is not kept. It arrives with null for its text (Laravel turns
     * '' into null), and the studio cannot draw a design that holds one. Designs saved with one open again too.
     *
     * @param  array<int, mixed>  $elements
     * @return array<int, mixed>
     */
    private static function withoutEmptyText(array $elements): array
    {
        return array_values(array_filter(
            $elements,
            fn (mixed $element): bool => ! is_array($element)
                || ($element['type'] ?? null) !== 'text'
                || ! array_key_exists('text', $element)
                || trim((string) $element['text']) !== '',
        ));
    }

    private function findReadable(Request $request, mixed $id): ?Design
    {
        if (! is_string($id) || $id === '') {
            return null;
        }

        $design = Design::query()->find($id);

        if (! $design) {
            return null;
        }

        Gate::authorize('view', $design);

        return $design;
    }

    /**
     * A picture placed in the studio arrives as a long data: string. Keeping it inside the design would
     * grow the record with every picture (MongoDB stops at 16 MB), so each one becomes a private file
     * and the element keeps only its address. Pictures that already have an address are left alone.
     *
     * @param  array<int, mixed>  $elements
     * @return array<int, mixed>
     */
    private function moveImagesToFiles(array $elements, string $ownerId): array
    {
        $extensions = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp', 'image/gif' => 'gif'];

        foreach ($elements as $index => $element) {
            $src = is_array($element) && ($element['type'] ?? null) === 'image' ? ($element['src'] ?? null) : null;

            if (! is_string($src) || ! preg_match('#^data:image/(?:png|jpe?g|webp|gif);base64,#', $src)) {
                continue;
            }

            $raw = base64_decode(substr($src, (int) strpos($src, ',') + 1), true);
            $info = $raw === false ? false : @getimagesizefromstring($raw);

            if ($raw === false || strlen($raw) > 25 * 1024 * 1024 || $info === false || ! isset($extensions[$info['mime']])) {
                throw ValidationException::withMessages(['elements' => 'A picture in the design is not a PNG, JPEG, WebP or GIF under 25 MB.']);
            }

            $path = StoredFile::put('designs/images/'.$ownerId, $extensions[$info['mime']], $raw);
            $elements[$index]['src'] = '/designs/images/'.basename($path);
        }

        return $elements;
    }

    /** Where a person's uploaded print files are kept until a design uses them, and after that. */
    public static function originalsOf(string $userId): string
    {
        return 'designs/originals/'.$userId;
    }

    /**
     * The customer's own file behind the imported artwork, as a path on the private disk. Only a file this
     * person uploaded, the one on their own order, or the one the design already had. Null when nothing
     * in the design comes from a file.
     *
     * @param  array<string, mixed>  $data
     */
    private function original(array $data, ?Design $design, string $userId): ?string
    {
        if (! collect((array) $data['elements'])->contains(fn ($element) => is_array($element) && isset($element['origin']))) {
            return null;
        }

        $name = $data['original'] ?? null;
        $path = match (true) {
            // validate() has already checked that the order is theirs.
            $name === 'order' => empty($data['order_id']) ? null : Order::query()->find((string) $data['order_id'])?->design_vector_path,
            is_string($name) => self::originalsOf($userId).'/'.$name,
            default => $design?->original_path,
        };

        return is_string($path) && $path !== '' && ! StoredFile::isLegacy($path) && StoredFile::disk()->exists($path) ? $path : null;
    }

    /**
     * Without the file, "this came from page 1" would promise a sharp print that cannot be made.
     *
     * @param  array<int, mixed>  $elements
     * @return array<int, mixed>
     */
    private function withoutOrigins(array $elements): array
    {
        return array_map(fn ($element) => is_array($element) ? Arr::except($element, ['origin']) : $element, $elements);
    }

    private function storePreview(string $dataUrl): string
    {
        if (! preg_match('#^data:image/(png|jpeg|jpg);base64,#', $dataUrl, $matches)) {
            throw ValidationException::withMessages(['preview' => 'Preview must be a PNG or JPEG.']);
        }

        $raw = base64_decode(substr($dataUrl, (int) strpos($dataUrl, ',') + 1), true);

        if ($raw === false) {
            throw ValidationException::withMessages(['preview' => 'Preview could not be read.']);
        }

        if (strlen($raw) > 3 * 1024 * 1024) {
            throw ValidationException::withMessages(['preview' => 'Preview is larger than 3 MB.']);
        }

        // It has to be a picture of the kind it says, not just text with an image header on the front.
        $info = @getimagesizefromstring($raw);

        if ($info === false || ! in_array($info['mime'], ['image/png', 'image/jpeg'], true)) {
            throw ValidationException::withMessages(['preview' => 'Preview must be a PNG or JPEG.']);
        }

        return StoredFile::put('designs', $matches[1] === 'png' ? 'png' : 'jpg', $raw);
    }

    private function storeSvg(mixed $svg): ?string
    {
        $clean = is_string($svg) ? SvgSanitizer::clean($svg, compact: true) : null;

        if ($clean === null) {
            return null;
        }

        return StoredFile::put('designs', 'svg', $clean);
    }

    private function safeReturn(mixed $return): string
    {
        $fallback = '/order-form';

        if (! is_string($return) || ! str_starts_with($return, '/')) {
            return $fallback;
        }

        $path = (string) strtok($return, '?');

        // Plain site paths only. No backslashes, encoded slashes, dots or doubled slashes,
        // which browsers can read as another host or a way out of the site.
        if (preg_match('#^/[A-Za-z0-9/_-]*$#', $path) !== 1 || str_contains($path, '//')) {
            return $fallback;
        }

        $query = str_contains($return, '?') ? substr($return, strpos($return, '?') + 1) : null;
        parse_str($query ?? '', $params);
        unset($params['design']);

        $rebuilt = $path;

        if ($params !== []) {
            $rebuilt .= '?'.http_build_query($params);
        }

        return $rebuilt;
    }
}
