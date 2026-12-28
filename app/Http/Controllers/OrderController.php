<?php

namespace App\Http\Controllers;

use App\Exceptions\StaleOrderTransition;
use App\Http\Requests\StoreOrderRequest;
use App\Models\Design;
use App\Models\Message;
use App\Models\Order;
use App\Models\OrderAmendment;
use App\Models\Payment;
use App\Models\Product;
use App\Rules\IsUploadKind;
use App\Support\Amendments;
use App\Support\ChipPayments;
use App\Support\Documents;
use App\Support\Money;
use App\Support\Notifier;
use App\Support\OrderFilters;
use App\Support\OrderFormatter;
use App\Support\OrderPricing;
use App\Support\OrderStatus;
use App\Support\PaymentFormatter;
use App\Support\QrCode;
use App\Support\RasterizerBusy;
use App\Support\Shop;
use App\Support\StoredFile;
use App\Support\SvgSanitizer;
use App\Support\UploadKind;
use App\Support\VectorRasterizer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class OrderController extends Controller
{
    /** The order columns a request may set, directly or through a design it owns. */
    private const STORED_FIELDS = [
        'product_id', 'product_name', 'order_name', 'sizes', 'total_quantity', 'total_sen', 'deposit_sen',
        'remaining_balance_sen', 'items', 'due_date', 'notes', 'fulfilment', 'delivery_address', 'design_id', 'design_file_path', 'design_source_path',
        'design_print_path', 'design_front_path', 'design_back_path', 'design_edit', 'design_doc',
        'design_model_path', 'design_vector_path', 'design_vector_raster_path', 'design_vector_pages',
        'design_layout_svg_path', 'design_panels',
    ];

    /** Any of these set means the order carries artwork. */
    private const DESIGN_PATH_FIELDS = [
        'design_id', 'design_file_path', 'design_source_path', 'design_print_path', 'design_front_path',
        'design_back_path', 'design_vector_path', 'design_layout_svg_path',
    ];

    public function dashboard(Request $request): RedirectResponse|Response
    {
        $user = $request->user();

        if ($user && $user->getAttribute('role') === 'tailor') {
            return redirect()->route('tailor.dashboard');
        }

        $orders = $user->orders()
            ->with('customer')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (Order $order) => OrderFormatter::forCustomer($order))
            ->all();

        return Inertia::render('CustomerDashboard', [
            'orders' => OrderFormatter::withDesigns($this->withModels($orders)),
            // For the garment each order is drawn with, and the "make another" shelf.
            'products' => ProductController::shelf(),
        ]);
    }

    /**
     * Adds modelPath, the 3D model of each order's product, so a page can draw the garment in its own colour.
     * One query for the whole list.
     *
     * @param  array<int, array<string, mixed>>  $orders
     * @return array<int, array<string, mixed>>
     */
    private function withModels(array $orders): array
    {
        $ids = array_values(array_unique(array_filter(array_column($orders, 'productId'))));
        $models = $ids === []
            ? []
            : Product::query()->whereIn('_id', $ids)->get()
                ->mapWithKeys(fn (Product $product) => [(string) $product->id => $product->model_path])
                ->all();

        return array_map(fn (array $order) => [...$order, 'modelPath' => $models[$order['productId'] ?? ''] ?? null], $orders);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Order::class);

        return Inertia::render('OrderForm', [
            'products' => $this->products(),
            'design' => $this->designFor($request, $request->query('design')),
            'productId' => $request->query('product'),
            'needsPhone' => ! filled($request->user()->phone),
        ]);
    }

    public function show(Request $request, Order $order): Response
    {
        Gate::authorize('view', $order);
        $order = Order::with('customer')->findOrFail((string) $order->id);
        $messages = Message::query()
            ->where('order_id', (string) $order->id)
            ->orderBy('created_at')
            ->get()
            ->map(fn (Message $message) => [
                'id' => (string) $message->id,
                'sender' => (string) $message->sender_role,
                'text' => (string) $message->body,
                'via' => (string) ($message->channel ?? 'web'),
                'time' => Shop::format($message->created_at, 'j M, g:i a'),
            ])
            ->all();

        return Inertia::render('OrderTracking', [
            'order' => OrderFormatter::withDesigns($this->withModels([OrderFormatter::forCustomer($order)]))[0],
            'messages' => $messages,
            'payments' => Payment::query()
                ->where('order_id', (string) $order->id)
                ->orderBy('created_at')
                ->get()
                ->map(fn (Payment $payment) => PaymentFormatter::present($payment))
                ->all(),
            'viewer' => $this->viewer($request, $order),
            'amendments' => OrderAmendment::query()
                ->where('order_id', (string) $order->id)
                ->orderByDesc('created_at')
                ->get()
                ->map(fn (OrderAmendment $amendment) => Amendments::present($amendment))
                ->all(),
            'amendable' => $this->amendable($request, $order),
            // Only the customer sees their code. The tailor types what they are shown.
            'pickupCode' => (string) $order->customer_id === (string) $request->user()->id && $order->status === 'ready'
                ? $order->pickup_code
                : null,
            'paymentQr' => $this->paymentQr($request, $order),
        ]);
    }

    /**
     * What the change-request form needs, or null when this person cannot send one now.
     *
     * @return array<string, mixed>|null
     */
    private function amendable(Request $request, Order $order): ?array
    {
        if ((string) $order->customer_id !== (string) $request->user()->id || $request->user()->isTailor() || Amendments::problem($order) !== null) {
            return null;
        }

        $closes = Amendments::closesAt($order);

        return [
            'closesAt' => $closes ? Shop::format($closes, 'd M Y, g:i a') : null,
            // Sen, so the page adds up exactly as the server does.
            'lines' => array_map(fn (array $line) => [
                'product' => $line['product_name'],
                'sizes' => array_map(
                    fn (string $size, int $price) => ['size' => $size, 'quantity' => $line['sizes'][$size], 'priceSen' => $price],
                    array_map(strval(...), array_keys($line['prices'])),
                    array_values($line['prices']),
                ),
                'players' => $line['players'],
            ], Amendments::lines($order)),
            'deliveryFeeSen' => (int) $order->delivery_fee_sen,
            'totalSen' => (int) $order->total_sen,
            'paidSen' => Amendments::paidSen($order),
        ];
    }

    /**
     * The QR for an unpaid online payment, for the tailor's screen.
     *
     * @return array{image: string, kind: string, amount: float}|null
     */
    private function paymentQr(Request $request, Order $order): ?array
    {
        if ($request->user()?->getAttribute('role') !== 'tailor') {
            return null;
        }

        $payment = Payment::query()->where('order_id', (string) $order->id)->where('method', 'chip')->where('status', Payment::PENDING)->first();

        return $payment && filled($payment->chip_checkout_url)
            ? ['image' => QrCode::dataUri((string) $payment->chip_checkout_url), 'kind' => (string) $payment->kind, 'amount' => Money::toRm((int) $payment->amount_sen)]
            : null;
    }

    public function myOrders(Request $request): Response
    {
        $filters = OrderFilters::fromRequest($request);
        $orders = $filters->apply(Order::with('customer')->where('customer_id', (string) $request->user()->id))
            ->orderByDesc('created_at')
            ->paginate(OrderFilters::PER_PAGE)
            ->withQueryString();

        return Inertia::render('MyOrders', [
            'orders' => OrderFormatter::withDesigns($this->withModels($orders->getCollection()->map(fn (Order $order) => OrderFormatter::forCustomer($order))->values()->all())),
            'pagination' => OrderFilters::pageInfo($orders),
            'filters' => $filters->toArray(),
        ]);
    }

    public function store(StoreOrderRequest $request): RedirectResponse
    {
        $validated = $this->payload($request);
        $validated['customer_id'] = Auth::id();
        $validated['status'] = 'pending';

        $order = Order::create($validated);
        $this->attachDesign($request, $order);

        $reference = (string) $order->number;

        Notifier::to(
            (string) $order->customer_id,
            'order',
            'Order submitted',
            "{$reference} is waiting for the tailor to review it.",
            (string) $order->id,
        );
        Notifier::toTailors(
            'order',
            'New order',
            "{$request->user()->name} submitted {$reference}.",
            (string) $order->id,
            mail: true,
        );

        return redirect()
            ->route('my-orders')
            ->with('success', 'Order submitted successfully!');
    }

    public function rasterize(Request $request, VectorRasterizer $rasterizer): JsonResponse|StreamedResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'max:51200', new IsUploadKind(['pdf', 'eps', 'svg'])],
        ]);

        $file = $request->file('file');
        abort_unless($file instanceof UploadedFile, 422);

        // Pictures drawn before any order exists are kept in a folder only this person can read.
        $directory = 'designs/previews/'.$request->user()->id;

        if (str_contains((string) $request->header('Accept'), 'application/x-ndjson')) {
            return response()->stream(function () use ($rasterizer, $file, $directory) {
                while (ob_get_level() > 0) {
                    ob_end_flush();
                }

                try {
                    $raster = $rasterizer->rasterize($file, function (int $page, int $pages, bool $finished): void {
                        echo json_encode([
                            'event' => 'prepare',
                            'page' => $page,
                            'pages' => $pages,
                            'done' => $finished ? $page : max(0, $page - 1),
                        ])."\n";
                        flush();
                    }, $directory);
                    $original = $this->keepOriginal($file);

                    echo json_encode([
                        'event' => 'done',
                        'raster' => $this->previewUrl($raster['path']),
                        'pages' => $raster['pages'],
                        'rasters' => array_map($this->previewUrl(...), $raster['rasters']),
                        'original' => $original,
                    ])."\n";
                    flush();
                } catch (\RuntimeException|ValidationException $exception) {
                    // The answer has started, so nothing else can turn a refusal into a message any more.
                    echo json_encode([
                        'event' => 'error',
                        'message' => $exception->getMessage(),
                    ])."\n";
                    flush();
                }
            }, 200, [
                'Content-Type' => 'application/x-ndjson',
                'Cache-Control' => 'no-cache',
                'X-Accel-Buffering' => 'no',
            ]);
        }

        try {
            $raster = $rasterizer->rasterize($file, null, $directory);

            return response()->json([
                'raster' => $this->previewUrl($raster['path']),
                'pages' => $raster['pages'],
                'rasters' => array_map($this->previewUrl(...), $raster['rasters']),
                'original' => $this->keepOriginal($file),
            ]);
        } catch (RasterizerBusy $exception) {
            // Plain JSON on purpose: abort() adds the exception, file and trace when debug is on.
            return response()->json(['message' => $exception->getMessage()], 503);
        } catch (\RuntimeException $exception) {
            return response()->json(['message' => $exception->getMessage()], 422);
        }
    }

    public function edit(Request $request, Order $order): Response|RedirectResponse
    {
        Gate::authorize('update', $order);
        $order = Order::findOrFail((string) $order->id);

        if (! OrderStatus::canEdit((string) $order->status)) {
            return $this->tooLateToEdit(redirect()->route('order-tracking', $order));
        }

        return Inertia::render('OrderForm', [
            'products' => $this->products(),
            'orderToEdit' => OrderFormatter::forEdit($order),
            // The designer sends the customer back here with the design they just made, which replaces the order's own.
            'design' => $this->designFor($request, $request->query('design') ?? (string) $order->design_id),
            'productId' => $order->product_id,
            'needsPhone' => ! filled($request->user()->phone),
        ]);
    }

    public function update(StoreOrderRequest $request, Order $order): RedirectResponse
    {
        $order = Order::findOrFail((string) $order->id);

        if (! OrderStatus::canEdit((string) $order->status)) {
            return $this->tooLateToEdit(back());
        }

        $sentAgain = $order->status === 'rejected';

        try {
            $order->revise($this->payload($request, $order));

            // A rejected order goes back to pending, and that is recorded. Editing a pending one is not a status change.
            if ($sentAgain) {
                $order->transitionTo('pending', $request->user(), 'Edited and resubmitted', ['rejection_reason' => null]);
            }
        } catch (StaleOrderTransition) {
            return $this->tooLateToEdit(redirect()->route('order-tracking', $order));
        }

        $this->attachDesign($request, $order);

        Notifier::toTailors(
            'order',
            'Order updated',
            $request->user()->name.' '.($sentAgain ? 'changed and sent again' : 'changed')." {$order->number}.",
            (string) $order->id,
            mail: true,
        );

        return redirect()
            ->route('my-orders')
            ->with('success', $sentAgain ? 'Your order was sent again.' : 'Your changes are saved.');
    }

    private function tooLateToEdit(RedirectResponse $response): RedirectResponse
    {
        Inertia::flash('toast', ['type' => 'error', 'message' => 'This order can no longer be edited. If something has to change, message the shop on the order page.']);

        return $response;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function products(): array
    {
        return Product::query()
            ->available()
            ->orderBy('name')
            ->get()
            ->map(fn (Product $product) => ProductController::present($product))
            ->all();
    }

    /**
     * @return array<string, mixed>|null
     */
    private function designFor(Request $request, mixed $id): ?array
    {
        if (! is_string($id) || $id === '') {
            return null;
        }

        $design = Design::query()->find($id);

        if (! $design) {
            return null;
        }

        Gate::authorize('view', $design);

        return DesignController::present($design);
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(StoreOrderRequest $request, ?Order $existing = null): array
    {
        $validated = $request->safe()->except([
            'design_file',
            'design_source',
            'design_print',
            'design_front',
            'design_back',
            'design_vector',
            'design_edit',
            'design_doc',
            'design_panels',
            'design_panel_labels',
            'sheet_removed',
            'clear_sheet',
            'vector_removed',
        ]);
        // Prices come from the catalog. The request only says which products and how many.
        $validated = [...Arr::except($validated, ['items']), ...OrderPricing::quote($validated['items'])];
        $this->authorizeDesign($request, $validated);
        $validated['order_name'] = filled($validated['order_name'] ?? null)
            ? trim((string) $validated['order_name'])
            : null;

        $validated['fulfilment'] = ($validated['fulfilment'] ?? null) === 'delivery' ? 'delivery' : 'pickup';
        $validated['delivery_address'] = $validated['fulfilment'] === 'delivery' ? trim((string) ($validated['delivery_address'] ?? '')) : null;

        $hasPreview = $request->hasFile('design_file');
        $hasLayout = $request->hasFile('design_print')
            || $request->hasFile('design_front')
            || $request->hasFile('design_back')
            || is_array($request->file('design_panels'));

        if ($hasPreview || $hasLayout) {
            if ($hasPreview) {
                $validated['design_file_path'] = $this->storePrivate($this->uploaded($request, 'design_file'));
            }
            $validated['has_design'] = true;
            $validated['design_source_path'] = $request->hasFile('design_source')
                ? $this->storePrivate($this->uploaded($request, 'design_source'))
                : $existing?->design_source_path;
            $validated['design_print_path'] = $request->hasFile('design_print')
                ? $this->storePrivate($this->uploaded($request, 'design_print'), compact: true)
                : $existing?->design_print_path;
            $validated['design_front_path'] = $request->hasFile('design_front')
                ? $this->storePrivate($this->uploaded($request, 'design_front'))
                : $existing?->design_front_path;
            $validated['design_back_path'] = $request->hasFile('design_back')
                ? $this->storePrivate($this->uploaded($request, 'design_back'))
                : $existing?->design_back_path;
            $this->applyDocument($request, $validated, $existing);
            $this->applyVector($request, $validated, $existing);
            $this->applyPanels($request, $validated, $existing);
            $validated['design_layout_svg_path'] = $validated['design_print_path'] ?: $existing?->design_layout_svg_path;
            $validated['design_model_path'] = $validated['design_model_path'] ?? $existing?->design_model_path;

            if ($request->boolean('clear_sheet')) {
                $validated['design_print_path'] = null;
                $validated['design_front_path'] = null;
                $validated['design_back_path'] = null;
                $validated['design_edit'] = null;
                $validated['design_doc'] = null;
                $validated['design_model_path'] = null;
                $validated['design_layout_svg_path'] = null;
                $validated['design_panels'] = null;
            }
        } elseif ($request->boolean('sheet_removed')) {
            $validated['design_source_path'] = null;
            $validated['design_print_path'] = null;
            $validated['design_front_path'] = null;
            $validated['design_back_path'] = null;
            $validated['design_edit'] = null;
            $validated['design_doc'] = null;
            $validated['design_model_path'] = null;
            $validated['design_vector_path'] = null;
            $validated['design_vector_raster_path'] = null;
            $validated['design_vector_pages'] = null;
            $validated['design_layout_svg_path'] = null;
            $validated['design_panels'] = null;
            $this->applyDesignPreview($request, $validated, $existing, false);
            // A studio design that replaces older artwork brings its own print layout. With no design id this does nothing.
            $this->applySavedPrint($validated);
        } elseif (! empty($validated['design_id'])) {
            $this->applyDesignPreview($request, $validated, $existing, false);
            $this->keepSheet($validated, $existing);
            $this->applySavedPrint($validated);
        } elseif ($existing) {
            $this->keepSheet($validated, $existing);
            $validated['design_file_path'] = $existing->design_file_path;
            $validated['design_id'] = $existing->design_id;
        }

        return $this->stored($validated, $existing);
    }

    /**
     * An order may only point at a design its customer owns.
     *
     * @param  array<string, mixed>  $validated
     */
    private function authorizeDesign(Request $request, array &$validated): void
    {
        if (! filled($validated['design_id'] ?? null)) {
            $validated['design_id'] = null;

            return;
        }

        $design = Design::query()->find((string) $validated['design_id']);
        abort_unless($design && (string) $design->user_id === (string) $request->user()->id, 403);
    }

    /**
     * Only these keys ever reach the database, and only in this shape. File paths come from
     * files this server stored or from the customer's own design, never from the request.
     * `has_design` follows from those paths instead of from a flag the client sends.
     *
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    private function stored(array $validated, ?Order $existing): array
    {
        $stored = Arr::only($validated, self::STORED_FIELDS);

        $current = fn (string $key) => array_key_exists($key, $validated) ? $validated[$key] : $existing?->{$key};
        $hasPanels = collect((array) $current('design_panels'))->isNotEmpty();

        $stored['has_design'] = $hasPanels || collect(self::DESIGN_PATH_FIELDS)->contains(fn (string $key) => filled($current($key)));

        return $stored;
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function applySavedPrint(array &$validated): void
    {
        if (empty($validated['design_id'])) {
            return;
        }

        $design = Design::query()->find((string) $validated['design_id']);

        if (! $design) {
            return;
        }

        // The customer's own file, when the design was started from one. The .ai takes its art from there.
        $validated['design_vector_path'] = $design->original_path;
        $validated['design_vector_raster_path'] = null;
        $validated['design_vector_pages'] = null;

        if (! filled($design->print_path)) {
            return;
        }

        $validated['design_print_path'] = $design->print_path;
        $validated['design_layout_svg_path'] = $design->print_path;
        $validated['has_design'] = true;
        $production = $design->production;

        if (is_array($production) && is_string($production['garment'] ?? null) && preg_match('#^/models/[A-Za-z0-9_.-]+\.glb$#', $production['garment']) === 1) {
            $validated['design_model_path'] = $production['garment'];
        }
    }

    /**
     * Keeps an uploaded vector file next to its previews, so a design started from it can print from the file
     * itself. Returns its name. `files:prune` removes it after a day if no design took it.
     */
    private function keepOriginal(UploadedFile $file): string
    {
        return basename($this->storePrivate($file, directory: DesignController::originalsOf((string) request()->user()?->id)));
    }

    private function previewUrl(string $path): string
    {
        return '/designs/previews/'.basename($path);
    }

    /**
     * Keeps an upload on the private disk under a server-made name, with the extension of
     * what the file really is, and returns its path on that disk.
     */
    private function storePrivate(UploadedFile $file, bool $compact = false, string $directory = 'designs'): string
    {
        $extension = UploadKind::extensionFor($file);

        if ($extension === 'svg') {
            $clean = SvgSanitizer::clean((string) file_get_contents((string) $file->getRealPath()), $compact);

            if ($clean === null) {
                throw ValidationException::withMessages(['design' => 'An SVG file could not be made safe to keep.']);
            }

            return StoredFile::put($directory, 'svg', $clean);
        }

        return (string) $file->storeAs($directory, Str::uuid().'.'.$extension, 'local');
    }

    private function uploaded(Request $request, string $key): UploadedFile
    {
        $file = $request->file($key);
        abort_unless($file instanceof UploadedFile, 422);

        return $file;
    }

    /** @return array<string, mixed>|null */
    private function designJson(mixed $value): ?array
    {
        if (is_array($value)) {
            return $value;
        }

        if (! is_string($value) || $value === '') {
            return null;
        }

        $decoded = json_decode($value, true);

        return is_array($decoded) ? $decoded : null;
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function applyDocument(Request $request, array &$validated, ?Order $existing): void
    {
        $doc = $this->designJson($request->input('design_doc'));
        $edit = $this->designJson($request->input('design_edit'));

        if (is_array($doc)) {
            $validated['design_doc'] = $doc;
            $validated['design_edit'] = $this->sheetSlice($doc);

            return;
        }

        if (is_array($edit)) {
            $validated['design_edit'] = $edit;
            $validated['design_doc'] = $this->docFromEdit($edit, (string) ($validated['design_model_path'] ?? ''));

            return;
        }

        $validated['design_edit'] = $existing?->design_edit;
        $validated['design_doc'] = $existing?->design_doc;
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function applyVector(Request $request, array &$validated, ?Order $existing): void
    {
        if ($request->hasFile('design_vector')) {
            $file = $this->uploaded($request, 'design_vector');
            $validated['design_vector_path'] = $this->storePrivate($file);

            try {
                $raster = app(VectorRasterizer::class)->rasterize($file);
                $validated['design_vector_raster_path'] = $raster['path'];
                $validated['design_vector_pages'] = $raster['pages'];
            } catch (\Throwable) {
                $validated['design_vector_raster_path'] = null;
                $validated['design_vector_pages'] = null;
            }

            return;
        }

        if ($request->boolean('vector_removed')) {
            $validated['design_vector_path'] = null;
            $validated['design_vector_raster_path'] = null;
            $validated['design_vector_pages'] = null;

            return;
        }

        $validated['design_vector_path'] = $existing?->design_vector_path;
        $validated['design_vector_raster_path'] = $existing?->design_vector_raster_path;
        $validated['design_vector_pages'] = $existing?->design_vector_pages;
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function applyPanels(Request $request, array &$validated, ?Order $existing): void
    {
        /** @var array<array-key, mixed>|UploadedFile|null $files */
        $files = $request->file('design_panels');

        if (! is_array($files) || $files === []) {
            $validated['design_panels'] = $existing?->design_panels;

            return;
        }

        $labels = json_decode((string) $request->input('design_panel_labels', ''), true);

        if (! is_array($labels)) {
            $labels = [];
        }

        $panels = [];

        foreach ($files as $id => $file) {
            if (! is_string($id) || preg_match('/^[a-z_]+$/', $id) !== 1 || ! $file instanceof UploadedFile) {
                continue;
            }

            $panels[] = [
                'id' => $id,
                'label' => is_string($labels[$id] ?? null) ? $labels[$id] : $id,
                'path' => $this->storePrivate($file),
            ];
        }

        $validated['design_panels'] = $panels;
    }

    /**
     * @param  array<string, mixed>  $doc
     * @return array<string, mixed>
     */
    private function sheetSlice(array $doc): array
    {
        if (isset($doc['front']) && ! isset($doc['version'])) {
            return $doc;
        }

        $panels = is_array($doc['panels'] ?? null) ? $doc['panels'] : [];
        $pushes = [];

        foreach (is_array($doc['pushes'] ?? null) ? $doc['pushes'] : [] as $push) {
            if (! is_array($push)) {
                continue;
            }

            $panel = $push['panel'] ?? $push['half'] ?? null;

            if (! in_array($panel, ['front', 'back'], true)) {
                continue;
            }

            $pushes[] = [
                'half' => $panel,
                'x' => (float) ($push['x'] ?? 0),
                'y' => (float) ($push['y'] ?? 0),
                'dx' => (float) ($push['dx'] ?? 0),
                'dy' => (float) ($push['dy'] ?? 0),
            ];
        }

        return [
            'crop' => ($doc['crop'] ?? true) !== false,
            'front' => $this->placement($panels['front'] ?? null),
            'back' => $this->placement($panels['back'] ?? null),
            'pushes' => $pushes,
        ];
    }

    /**
     * @param  array<string, mixed>  $edit
     * @return array<string, mixed>
     */
    private function docFromEdit(array $edit, string $garment): array
    {
        $pushes = [];

        foreach (is_array($edit['pushes'] ?? null) ? $edit['pushes'] : [] as $push) {
            if (! is_array($push)) {
                continue;
            }

            $panel = $push['half'] ?? $push['panel'] ?? null;

            if (! in_array($panel, ['front', 'back'], true)) {
                continue;
            }

            $pushes[] = [
                'panel' => $panel,
                'x' => (float) ($push['x'] ?? 0),
                'y' => (float) ($push['y'] ?? 0),
                'dx' => (float) ($push['dx'] ?? 0),
                'dy' => (float) ($push['dy'] ?? 0),
            ];
        }

        return [
            'version' => 1,
            'garment' => $garment,
            'size' => 'M',
            'crop' => ($edit['crop'] ?? true) !== false,
            'panels' => [
                'front' => $this->placement($edit['front'] ?? null),
                'back' => $this->placement($edit['back'] ?? null),
            ],
            'pushes' => $pushes,
            'upload' => null,
        ];
    }

    /**
     * @return array{panX: float, panY: float, scale: float}
     */
    private function placement(mixed $value): array
    {
        $source = is_array($value) ? $value : [];
        $scale = (float) ($source['scale'] ?? 1);

        return [
            'panX' => (float) ($source['panX'] ?? 0),
            'panY' => (float) ($source['panY'] ?? 0),
            'scale' => $scale > 0 ? $scale : 1,
        ];
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function applyDesignPreview(Request $request, array &$validated, ?Order $existing, bool $keepFile): void
    {
        if (! empty($validated['design_id'])) {
            $design = Design::query()->find((string) $validated['design_id']);
            abort_unless($design && (string) $design->user_id === (string) $request->user()->id, 403);
            $validated['design_file_path'] = $design->preview_path;
            $validated['has_design'] = true;

            return;
        }

        if ($existing && $keepFile) {
            $validated['design_file_path'] = $existing->design_file_path;
            $validated['design_id'] = $existing->design_id;
            $validated['has_design'] = (bool) $existing->has_design;

            return;
        }

        $validated['design_file_path'] = null;
        $validated['design_id'] = $validated['design_id'] ?? null;
        $validated['has_design'] = false;
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function keepSheet(array &$validated, ?Order $existing): void
    {
        if (! $existing) {
            return;
        }

        $validated['design_source_path'] = $existing->design_source_path;
        $validated['design_print_path'] = $existing->design_print_path;
        $validated['design_front_path'] = $existing->design_front_path;
        $validated['design_back_path'] = $existing->design_back_path;
        $validated['design_edit'] = $existing->design_edit;
        $validated['design_doc'] = $existing->design_doc;
        $validated['design_model_path'] = $existing->design_model_path;
        $validated['design_vector_path'] = $existing->design_vector_path;
        $validated['design_vector_raster_path'] = $existing->design_vector_raster_path;
        $validated['design_vector_pages'] = $existing->design_vector_pages;
        $validated['design_layout_svg_path'] = $existing->design_layout_svg_path;
        $validated['design_panels'] = $existing->design_panels;
    }

    private function attachDesign(Request $request, Order $order): void
    {
        if (! $order->design_id) {
            return;
        }

        Design::query()
            ->where('user_id', (string) $request->user()->id)
            ->whereKey($order->design_id)
            ->update(['order_id' => (string) $order->id]);
    }

    /**
     * @return array{role: string, canDecide: bool, canPayDeposit: bool, canPayBalance: bool, canEdit: bool}
     */
    private function viewer(Request $request, Order $order): array
    {
        $isTailor = $request->user()?->getAttribute('role') === 'tailor';
        $owns = (string) $order->customer_id === (string) $request->user()?->id;
        $status = (string) $order->status;

        return [
            'role' => $isTailor ? 'tailor' : 'customer',
            'canDecide' => $isTailor && $status === 'pending',
            'canPayDeposit' => $owns && ! $isTailor && $status === 'accepted' && ! $this->hasLivePayment($order, 'deposit'),
            'canPayBalance' => $owns && ! $isTailor && $status === 'ready' && ! $this->hasLivePayment($order, 'balance'),
            'canVerifyPayments' => $isTailor,
            'canRecordCash' => $isTailor && (
                ($status === 'accepted' && ! $this->hasLivePayment($order, 'deposit'))
                || ($status === 'ready' && ! $this->hasLivePayment($order, 'balance'))
            ),
            'canEdit' => $owns && ! $isTailor && OrderStatus::canEdit($status),
            'canShowPaymentQr' => $isTailor && ChipPayments::enabled() && (
                ($status === 'accepted' && ! $this->hasLivePayment($order, 'deposit', exceptChip: true))
                || ($status === 'ready' && ! $this->hasLivePayment($order, 'balance', exceptChip: true))
            ),
            'canDispatch' => $isTailor && $status === 'ready' && $order->fulfilment === 'delivery',
            'canConfirmReceived' => $owns && ! $isTailor && $status === 'ready' && (bool) $order->dispatched_at,
            'documentTitle' => Documents::isInvoice($order) ? 'Invoice' : 'Quotation',
            // The one step a tailor may take by hand. Accept, reject and the deposit have their own actions.
            'advanceTo' => $isTailor && in_array($status, ['deposit_paid', 'in_production', 'quality_check', 'ready'], true)
                ? OrderStatus::next($status)
                : null,
            'canCancel' => ($isTailor || $owns) && OrderStatus::canCancel($status, $isTailor),
            'cancelNeedsSettlement' => $isTailor && OrderStatus::canCancel($status, true) && Payment::query()->where('order_id', (string) $order->id)->where('status', Payment::VERIFIED)->exists(),
        ];
    }

    /** With `exceptChip`, an online payment nobody has paid yet does not count: it can be shown again. */
    private function hasLivePayment(Order $order, string $kind, bool $exceptChip = false): bool
    {
        $payment = Payment::query()->where('active_key', $order->id.':'.$kind)->first();

        return $payment !== null && ! ($exceptChip && $payment->method === 'chip' && $payment->status === Payment::PENDING);
    }
}
