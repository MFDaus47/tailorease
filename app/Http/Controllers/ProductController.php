<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\Sticker;
use App\Support\Money;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class ProductController extends Controller
{
    /**
     * The products on sale, as the catalog, the home page and the dashboard show them.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function shelf(): array
    {
        return Product::query()
            ->available()
            ->orderBy('name')
            ->get()
            ->map(fn (Product $product) => self::present($product))
            ->all();
    }

    public function catalog(): Response
    {
        return Inertia::render('ApparelCatalog', [
            'products' => self::shelf(),
        ]);
    }

    /** One cut's public page: what it is, what it costs per piece and the sizes. Archived or unavailable cuts are a 404. */
    public function show(Product $product): Response
    {
        abort_unless($product->available && ! $product->isArchived(), 404);

        return Inertia::render('ProductDetail', ['product' => self::present($product)]);
    }

    public function home(): Response
    {
        return Inertia::render('welcome', [
            'products' => self::shelf(),
        ]);
    }

    public function manage(): Response
    {
        $products = Product::query()
            ->orderBy('name')
            ->get()
            ->map(fn (Product $product) => self::present($product))
            ->all();

        $stickers = Sticker::query()
            ->orderBy('category')
            ->orderBy('name')
            ->get()
            ->map(fn (Sticker $sticker) => self::presentSticker($sticker))
            ->all();

        return Inertia::render('ManageCatalog', [
            'products' => $products,
            'stickers' => $stickers,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $product = Product::create($this->validated($request));

        return redirect()
            ->route('manage-catalog')
            ->with('success', "{$product->name} added to the catalog.");
    }

    public function update(Request $request, Product $product): RedirectResponse
    {
        $product->update($this->validated($request, $product));

        return redirect()
            ->route('manage-catalog')
            ->with('success', 'Product updated.');
    }

    public function availability(Product $product): RedirectResponse
    {
        $product->update(['available' => ! $product->available]);

        return back()->with('success', 'Availability updated.');
    }

    /** A product is never deleted: past orders and reports still name it. Archiving takes it off sale. */
    public function archive(Product $product): RedirectResponse
    {
        $product->forceFill(['archived_at' => now()])->save();
        Inertia::flash('toast', ['type' => 'success', 'message' => "{$product->name} archived. Past orders keep it."]);

        return back();
    }

    public function restore(Product $product): RedirectResponse
    {
        $product->forceFill(['archived_at' => null])->save();
        Inertia::flash('toast', ['type' => 'success', 'message' => "{$product->name} restored."]);

        return back();
    }

    /**
     * @return array<string, mixed>
     */
    public static function present(Product $product): array
    {
        return [
            'id' => (string) $product->id,
            'name' => (string) $product->name,
            'description' => (string) ($product->description ?? ''),
            'category' => (string) $product->category,
            'image' => (string) ($product->image_path ?? ''),
            'modelPath' => $product->model_path ? (string) $product->model_path : null,
            'basePrice' => Money::toRm((int) $product->base_price_sen),
            'sizes' => array_map(fn (array $size) => [
                'code' => $size['code'],
                'surcharge' => Money::toRm($size['surcharge_sen']),
                'chest' => $size['chest'],
            ], $product->sizeList()),
            'depositRate' => (float) ($product->deposit_rate ?? 0.5),
            'available' => (bool) $product->available,
            'archived' => $product->isArchived(),
            'rating' => (float) ($product->rating ?? 0),
            // Display text the tailor fills in; null shows as "to be confirmed". Never used for pricing.
            'fabric' => filled($product->fabric) ? (string) $product->fabric : null,
            'colours' => filled($product->colours) ? (string) $product->colours : null,
            'leadTime' => filled($product->lead_time) ? (string) $product->lead_time : null,
            'minimumOrder' => filled($product->minimum_order) ? (string) $product->minimum_order : null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function presentSticker(Sticker $sticker): array
    {
        return [
            'id' => (string) $sticker->id,
            'name' => (string) $sticker->name,
            'slug' => (string) $sticker->slug,
            'category' => (string) $sticker->category,
            'tags' => is_array($sticker->tags) ? array_values($sticker->tags) : [],
            'svg' => (string) $sticker->svg,
            'active' => (bool) $sticker->active,
        ];
    }

    /** Remove an uploaded picture. A picture that ships with the app is not ours to delete. */
    private function forget(?string $imagePath): void
    {
        $prefix = Storage::disk('public')->url('products/');

        if ($imagePath && str_starts_with($imagePath, $prefix)) {
            Storage::disk('public')->delete('products/'.basename($imagePath));
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request, ?Product $product = null): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'category' => ['required', 'string', 'max:100'],
            // A free cut or a 0% deposit would leave an accepted order with nothing to pay, so it could never start.
            'base_price' => ['required', 'numeric', 'min:0.01'],
            'deposit_rate' => ['required', 'numeric', 'between:0.01,1'],
            'available' => ['required', 'boolean'],
            'rating' => ['nullable', 'numeric', 'min:0', 'max:5'],
            'image' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp', 'mimetypes:image/jpeg,image/png,image/webp', 'max:4096'],
            'sizes' => ['required', 'array', 'min:1', 'max:12'],
            'sizes.*.code' => ['required', 'string', 'regex:/^[A-Za-z0-9]{1,6}$/', 'distinct:ignore_case'],
            'sizes.*.surcharge' => ['nullable', 'numeric', 'min:0', 'max:500'],
            'sizes.*.chest' => ['nullable', 'string', 'max:80'],
            'model_path' => ['nullable', 'string', 'max:255', 'regex:#^/models/[A-Za-z0-9._-]+\.glb$#'],
            'fabric' => ['nullable', 'string', 'max:120'],
            'colours' => ['nullable', 'string', 'max:200'],
            'lead_time' => ['nullable', 'string', 'max:120'],
            'minimum_order' => ['nullable', 'string', 'max:120'],
        ], [
            'base_price.min' => 'Enter a price above RM 0.00.',
            'deposit_rate.between' => 'The deposit rate must be between 1% and 100%.',
            'sizes.*.code.required' => 'Give every size a short code, such as M or 3XL.',
            'sizes.*.code.regex' => 'A size code is up to 6 letters and numbers, such as M or 3XL.',
            'sizes.*.code.distinct' => 'Each size can be listed only once.',
            'sizes.*.surcharge.*' => 'A surcharge must be between RM 0 and RM 500.',
            'sizes.*.chest.max' => 'A fit note can be up to 80 characters.',
            'image.max' => 'The picture must be 4 MB or smaller.',
            'image.*' => 'The picture must be a JPG, PNG or WebP file.',
        ]);

        // The picture is an upload, never a typed address. A new one replaces and removes the old.
        $imagePath = $product?->image_path;

        if ($request->hasFile('image')) {
            $stored = $request->file('image')->store('products', 'public') ?: throw new \RuntimeException('The image could not be saved.');
            $this->forget($imagePath);
            $imagePath = Storage::disk('public')->url($stored);
        }

        return [
            'name' => $data['name'],
            'description' => $data['description'] ?? '',
            'category' => $data['category'],
            'base_price_sen' => Money::toSen($data['base_price']),
            'deposit_rate' => (float) $data['deposit_rate'],
            'available' => (bool) $data['available'],
            'rating' => (float) ($data['rating'] ?? $product?->rating ?? 0),
            'fabric' => filled($data['fabric'] ?? null) ? trim($data['fabric']) : null,
            'colours' => filled($data['colours'] ?? null) ? trim($data['colours']) : null,
            'lead_time' => filled($data['lead_time'] ?? null) ? trim($data['lead_time']) : null,
            'minimum_order' => filled($data['minimum_order'] ?? null) ? trim($data['minimum_order']) : null,
            'image_path' => $imagePath ?: '',
            'model_path' => $data['model_path'] ?? $product?->model_path,
            'sizes' => array_map(fn (array $size) => [
                'code' => strtoupper($size['code']),
                'surcharge_sen' => Money::toSen($size['surcharge'] ?? 0),
                'chest' => filled($size['chest'] ?? null) ? trim($size['chest']) : null,
            ], array_values($data['sizes'])),
        ];
    }
}
