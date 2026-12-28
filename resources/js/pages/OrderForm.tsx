import { router, usePage } from '@inertiajs/react';
import {
    ChevronLeft,
    RefreshCw,
    Layers,
    AlertTriangle,
    FileText,
    Upload,
    Calendar,
    ArrowRight,
    Info,
    Plus,
    Trash2,
    X,
    Package,
} from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import ShirtPreview from '@/components/apparel/ShirtPreview';
import OpenDesignerButton from '@/components/designer/OpenDesignerButton';
import TeamListEditor from '@/components/orders/TeamListEditor';
import TeamListSummary from '@/components/orders/TeamListSummary';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { useLeaveWarning } from '@/hooks/use-leave-warning';
import { useIsMobile } from '@/hooks/use-mobile';
import { composeDesignerPreview } from '@/lib/designer-atlas';
import { loadGarmentTemplate, panelById } from '@/lib/garment-template';
import { productPicture } from '@/lib/garments';
import { goBack } from '@/lib/go-back';
import { estimateOrder, formatRM } from '@/lib/money';
import {
    clearDraft,
    deleteFiles,
    draftMatches,
    draftScope,
    readDraft,
    saveFiles,
    takeFiles,
    writeDraft,
} from '@/lib/order-draft';
import type { OrderDraft } from '@/lib/order-draft';
import { isImagePreview } from '@/lib/order-label';
import { dueInfo } from '@/lib/order-status';
import type { PartColors } from '@/lib/part-colors';
import type { PrintLayout } from '@/lib/print-atlas';
import { DEFAULT_MODEL_PATH } from '@/lib/print-atlas';
import { composeSheetPreview } from '@/lib/print-sheet';
import { emptyDesign } from '@/lib/production-doc';
import { exportProductionFiles } from '@/lib/production-export';
import { measurePlacedSheet } from '@/lib/sheet-paint';
import {
    MAX_PER_SIZE,
    emptyQtys,
    normalizeSizes,
    sizeCodes,
    subtotalSen,
    sumSizes,
    unitPriceFor,
} from '@/lib/sizes';
import type { BulkSize, ProductSize } from '@/lib/sizes';
import { teamKitOf, withPlayer } from '@/lib/team-kit';
import {
    checkPlayers,
    countSizes,
    isBlank,
    realPlayers,
} from '@/lib/team-list';
import type { Player } from '@/lib/team-list';
import { isVectorFile, rasterizeForPreview } from '@/lib/vector-preview';
import type { DesignElement } from '@/types/designer';

function UploadMeter({
    label,
    percent,
}: {
    label: string;
    percent: number | null;
}) {
    return (
        <div className="w-full text-left">
            <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                <span>{label}</span>
                {percent !== null && <span>{percent}%</span>}
            </div>
            <div className="h-1 overflow-hidden rounded-sm bg-muted">
                <div
                    className="h-full bg-primary"
                    style={{ width: percent === null ? '100%' : `${percent}%` }}
                />
            </div>
        </div>
    );
}

// ─── Types ────────────────────────────────────────────────────────────────────

type Product = {
    id: string;
    name: string;
    category: string;
    basePrice: number;
    sizes?: ProductSize[];
    depositRate: number;
    image: string;
    modelPath?: string | null;
    description: string;
    available: boolean;
    rating: number;
    orders: number;
};

type OrderItem = {
    uid: string; // client-side unique id
    product: Product;
    /** With a team list, these are counted from it. */
    sizes: Record<string, number>;
    /** The team list, or null when the line is ordered by quantity. */
    players: Player[] | null;
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function SizeStepper({
    value: shown,
    onChange,
    active,
    label,
}: {
    value: number;
    onChange: (v: number) => void;
    active: boolean;
    label: string;
}) {
    // A quantity that came back from the server as "4" must not turn into "41" on +.
    const value = Math.max(0, Math.floor(Number(shown)) || 0);

    return (
        <div className="flex items-center gap-1.5">
            <button
                type="button"
                onClick={() => onChange(Math.max(0, value - 1))}
                disabled={value === 0}
                aria-label={`One fewer ${label}`}
                className={`flex h-11 w-11 items-center justify-center rounded-md border text-base font-semibold transition-all select-none ${
                    value === 0
                        ? 'cursor-not-allowed border-border text-muted-foreground'
                        : 'border-border text-foreground hover:bg-muted active:scale-95'
                }`}
            >
                −
            </button>
            {/* Typed counts matter for bulk orders: nobody wants to click + fifty times. */}
            <input
                type="text"
                inputMode="numeric"
                value={value}
                aria-label={`Quantity for ${label}`}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                    const digits = e.target.value
                        .replace(/\D/g, '')
                        .slice(0, 4);
                    onChange(
                        Math.min(
                            MAX_PER_SIZE,
                            digits === '' ? 0 : parseInt(digits, 10),
                        ),
                    );
                }}
                className={`h-11 w-14 rounded-md border border-input bg-transparent text-center text-sm font-bold tabular-nums transition-colors hover:border-border focus:border-ring focus:bg-card focus:ring-2 focus:ring-ring/20 focus:outline-none ${active ? 'text-primary' : 'text-foreground'}`}
            />
            <button
                type="button"
                onClick={() => onChange(Math.min(MAX_PER_SIZE, value + 1))}
                aria-label={`One more ${label}`}
                className="flex h-11 w-11 items-center justify-center rounded-md border border-border text-base font-semibold text-foreground transition-all select-none hover:bg-muted active:scale-95"
            >
                +
            </button>
        </div>
    );
}

function Card({
    children,
    className = '',
}: {
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <div
            className={`rounded-xl border border-border bg-card shadow-sm ${className}`}
        >
            {children}
        </div>
    );
}

function addDays(ymd: string, days: number): string {
    const [year, month, day] = ymd.split('-').map(Number);

    return new Date(Date.UTC(year, month - 1, day + days))
        .toISOString()
        .slice(0, 10);
}

function fromIsoDate(value: string): Date {
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);

    return new Date(year, (month || 1) - 1, day || 1);
}

function formatDueDate(value: string, long = true): string {
    return fromIsoDate(value).toLocaleDateString(
        'en-MY',
        long
            ? {
                  weekday: 'short',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
              }
            : { month: 'short', day: 'numeric', year: 'numeric' },
    );
}

function ProductPickerDialog({
    products,
    current,
    onSelect,
    onClose,
}: {
    products: Product[];
    current: string[];
    onSelect: (p: Product) => void;
    onClose: () => void;
}) {
    const [search, setSearch] = useState('');
    const available = products.filter(
        (p) =>
            p.available &&
            (search === '' ||
                p.name.toLowerCase().includes(search.toLowerCase())),
    );

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[80vh] flex-col gap-0 overflow-hidden bg-card p-0">
                <DialogHeader className="border-b border-border py-4 pr-12 pl-5 text-left">
                    <DialogTitle className="text-base">
                        Add a product
                    </DialogTitle>
                    <DialogDescription>
                        Pick what else to add to this order.
                    </DialogDescription>
                </DialogHeader>
                {/* Search */}
                <div className="border-b border-border px-5 py-3">
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        aria-label="Search products"
                        placeholder="Search products"
                        className="w-full rounded-lg border border-input bg-[var(--field)] px-3 py-2 text-sm transition-all focus:border-ring focus:ring-2 focus:ring-ring/20 focus:outline-none"
                        autoFocus
                    />
                </div>
                {/* Product list */}
                <div className="flex-1 space-y-2 overflow-y-auto p-3">
                    {available.length === 0 && (
                        <div className="py-10 text-center text-sm text-muted-foreground">
                            No products found.
                        </div>
                    )}
                    {available.map((p) => {
                        const alreadyAdded = current.includes(p.id);

                        return (
                            <button
                                key={p.id}
                                onClick={() => {
                                    if (!alreadyAdded) {
                                        onSelect(p);
                                        onClose();
                                    }
                                }}
                                disabled={alreadyAdded}
                                className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                                    alreadyAdded
                                        ? 'cursor-not-allowed border-border bg-muted/60 opacity-60'
                                        : 'border-border hover:border-ring hover:bg-muted/30 active:scale-[0.99]'
                                }`}
                            >
                                <img
                                    src={productPicture(p)}
                                    alt=""
                                    className="h-12 w-12 flex-shrink-0 rounded-lg bg-muted object-contain"
                                />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-semibold text-foreground">
                                        {p.name}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {p.category} · {formatRM(p.basePrice)}
                                        /pc
                                    </p>
                                </div>
                                {alreadyAdded ? (
                                    <span className="flex-shrink-0 rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-primary">
                                        Added
                                    </span>
                                ) : (
                                    <span className="flex-shrink-0 text-xs text-muted-foreground">
                                        + Add
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </DialogContent>
        </Dialog>
    );
}

// ─── Per-Item Size Card ───────────────────────────────────────────────────────

function OrderItemCard({
    item,
    index,
    isOnly,
    onSizeChange,
    onPlayersChange,
    ownFile,
    designed,
    openDesigner,
    onRemove,
}: {
    item: OrderItem;
    index: number;
    isOnly: boolean;
    onSizeChange: (uid: string, size: BulkSize, val: number) => void;
    onPlayersChange: (uid: string, players: Player[] | null) => void;
    /** The artwork is an uploaded file, which never opens in the designer, so its team list is typed here. */
    ownFile: boolean;
    designed: boolean;
    /** The button to this line's team list in the designer. */
    openDesigner: React.ReactNode;
    onRemove: (uid: string) => void;
}) {
    const { product, sizes, players } = item;
    // Kept so that looking at the quantities and coming back does not lose a typed list.
    const [setAside, setSetAside] = useState<Player[]>([]);
    const totalQty = sumSizes(sizes);
    const codes = sizeCodes(product.sizes);
    const activeLines = codes.filter((s) => sizes[s] > 0);

    return (
        <Card className="overflow-hidden">
            {/* Product header */}
            <div
                className={`flex items-center gap-3 border-b border-border px-5 py-3.5 ${index === 0 ? 'bg-muted/60' : 'bg-muted/20'}`}
            >
                {product.image && (
                    <img
                        src={productPicture(product)}
                        alt=""
                        className="h-10 w-10 flex-shrink-0 rounded-lg bg-muted object-contain"
                    />
                )}
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-foreground">
                        {product.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {product.category} ·{' '}
                        <span className="font-semibold text-foreground">
                            {formatRM(product.basePrice)}
                        </span>
                        /pc
                    </p>
                </div>
                <div className="flex flex-shrink-0 items-center gap-2">
                    {totalQty > 0 && players === null && (
                        <button
                            onClick={() =>
                                codes.forEach((s) =>
                                    onSizeChange(item.uid, s, 0),
                                )
                            }
                            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                            <RefreshCw size={10} /> Clear
                        </button>
                    )}
                    {!isOnly && (
                        <button
                            onClick={() => onRemove(item.uid)}
                            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                            title="Remove this product"
                            aria-label={`Remove ${product.name}`}
                        >
                            <Trash2 size={14} />
                        </button>
                    )}
                </div>
            </div>

            <div
                role="group"
                aria-label={`How to order ${product.name}`}
                className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3"
            >
                {(
                    [
                        [false, 'By quantity'],
                        [true, 'Team list'],
                    ] as const
                ).map(([team, label]) => (
                    <button
                        key={label}
                        type="button"
                        aria-pressed={(players !== null) === team}
                        onClick={() => {
                            if ((players !== null) === team) {
                                return;
                            }

                            if (!team) {
                                setSetAside(players ?? []);
                            }

                            onPlayersChange(item.uid, team ? setAside : null);
                        }}
                        className={`min-h-11 rounded-md border px-4 text-sm ${(players !== null) === team ? 'border-primary bg-card font-semibold text-foreground ring-1 ring-primary' : 'border-border bg-muted text-foreground'}`}
                    >
                        {label}
                    </button>
                ))}
                <p className="basis-full text-xs text-muted-foreground">
                    {players === null
                        ? 'Every shirt is the same. Choose Team list to give each player a name and number.'
                        : 'One row for each shirt. The sizes and the total are counted from the list.'}
                </p>
            </div>

            {players !== null &&
                (ownFile ? (
                    <div className="px-5 py-4">
                        <TeamListEditor
                            players={players}
                            codes={codes}
                            onChange={(next) => onPlayersChange(item.uid, next)}
                        />
                    </div>
                ) : (
                    <TeamListSummary
                        players={players}
                        codes={codes}
                        designed={designed}
                        action={openDesigner}
                    />
                ))}

            {/* Size rows */}
            <div className="divide-y divide-border" hidden={players !== null}>
                {codes.map((size) => {
                    const qty = sizes[size] ?? 0;
                    const active = qty > 0;
                    const unit = unitPriceFor(
                        product.basePrice,
                        product.sizes,
                        size,
                    );
                    const lineTotal = qty * unit;
                    const chest = product.sizes?.find(
                        (entry) => entry.code === size,
                    )?.chest;

                    return (
                        <div
                            key={size}
                            className={`flex items-center px-5 py-3 transition-colors ${active ? 'bg-muted/60' : 'hover:bg-muted/20'}`}
                        >
                            <div className="flex w-16 items-center">
                                <div
                                    className={`flex h-9 w-9 items-center justify-center rounded-lg border-2 text-sm font-bold transition-all ${active ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-border bg-background text-muted-foreground'}`}
                                >
                                    {size}
                                </div>
                            </div>
                            <div className="hidden min-w-0 flex-1 px-4 sm:block">
                                <p
                                    className={`text-xs font-medium transition-colors ${active ? 'text-primary' : 'text-muted-foreground'}`}
                                >
                                    {chest ?? `Size ${size}`}
                                </p>
                                {active && (
                                    <p className="mt-0.5 text-xs font-medium text-primary">
                                        {formatRM(unit)} × {qty} ={' '}
                                        {formatRM(lineTotal)}
                                    </p>
                                )}
                            </div>
                            <div className="flex items-center gap-3">
                                <SizeStepper
                                    value={qty}
                                    onChange={(v) =>
                                        onSizeChange(item.uid, size, v)
                                    }
                                    active={active}
                                    label={`${product.name} size ${size}`}
                                />
                                <span className="w-20 shrink-0 text-right text-xs font-semibold whitespace-nowrap text-primary tabular-nums">
                                    {active ? formatRM(lineTotal) : ''}
                                </span>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Item footer total */}
            <div
                className={`flex flex-wrap items-center gap-x-3 gap-y-2 border-t-2 px-5 py-3 transition-colors ${totalQty > 0 ? 'border-border bg-muted' : 'border-border bg-muted/20'}`}
            >
                <div
                    className={`flex items-center gap-2 text-sm font-bold ${totalQty > 0 ? 'text-primary' : 'text-muted-foreground'}`}
                >
                    <Layers size={14} />{' '}
                    {totalQty > 0 ? `${totalQty} pcs` : 'No sizes selected'}
                </div>
                {totalQty > 0 && (
                    <>
                        <span className="ml-auto text-sm font-bold whitespace-nowrap text-primary tabular-nums sm:order-last sm:ml-0">
                            {formatRM(
                                subtotalSen(
                                    product.basePrice,
                                    product.sizes,
                                    sizes,
                                ) / 100,
                            )}
                        </span>
                        <div className="flex w-full flex-wrap gap-1.5 sm:ml-auto sm:w-auto">
                            {activeLines.map((s) => (
                                <span
                                    key={s}
                                    className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground"
                                >
                                    {s}: {sizes[s]}
                                </span>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {totalQty === 0 && (
                <div className="flex items-center gap-2.5 border-t border-border bg-muted px-5 py-3">
                    <AlertTriangle
                        size={13}
                        className="flex-shrink-0 text-muted-foreground"
                    />
                    <p className="text-xs text-foreground">
                        {players === null
                            ? 'Add at least one size for this product, or remove it from the order.'
                            : 'Add at least one player with a size.'}
                    </p>
                </div>
            )}
        </Card>
    );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

let uidCounter = 0;
const newUid = () => `item-${++uidCounter}`;

function objectUrl(blob: Blob): string {
    return URL.createObjectURL(blob);
}

function loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () =>
            reject(new Error('The picture could not be read.'));
        image.src = url;
    });
}

async function shopLayout(
    url: string,
    modelPath: string | null,
    name: string | null,
) {
    const template = await loadGarmentTemplate(modelPath || DEFAULT_MODEL_PATH);
    const image = await loadImage(url);
    const boxes = measurePlacedSheet(image, true);
    const doc = emptyDesign(template.modelPath, name);

    return exportProductionFiles(image, boxes, doc, template);
}

function buildInitialItems(
    product: Product,
    orderToEdit: any,
    products: Product[],
): OrderItem[] {
    if (
        orderToEdit?.items &&
        Array.isArray(orderToEdit.items) &&
        orderToEdit.items.length > 0
    ) {
        return orderToEdit.items.map((it: any) => {
            const prod: Product = products.find(
                (p) => p.id === it.product_id,
            ) ?? {
                id: String(it.product_id ?? ''),
                name: it.product_name,
                category: '',
                basePrice: Number(it.base_price ?? 0),
                depositRate: 0.5,
                image: '',
                description: '',
                available: true,
                rating: 0,
                orders: 0,
            };

            return {
                uid: newUid(),
                product: prod,
                sizes: normalizeSizes(it.sizes, sizeCodes(prod.sizes)),
                players:
                    Array.isArray(it.players) && it.players.length > 0
                        ? it.players
                        : null,
            };
        });
    }

    // Legacy single-product or fresh start
    return [
        {
            uid: newUid(),
            product,
            sizes: normalizeSizes(orderToEdit?.sizes, sizeCodes(product.sizes)),
            players: null,
        },
    ];
}

// ─── Main Component ───────────────────────────────────────────────────────────

type StudioDesign = {
    id: string;
    name?: string;
    preview: string;
    previewLayout?: string;
    shirtColor?: string;
    partColors?: PartColors | null;
    elements?: DesignElement[];
};

// The server's limits (StoreOrderRequest): pictures 15 MB, vector files 50 MB.
const IMAGE_MAX_BYTES = 15 * 1024 * 1024;
const VECTOR_MAX_BYTES = 50 * 1024 * 1024;
const VECTOR_EXT = /\.(pdf|ai|eps|svg)$/i;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const TRIMS = [
    ['#ffffff', 'White'],
    ['#000000', 'Black'],
] as const;

function baseName(path: string): string {
    return decodeURIComponent(path.split('?')[0].split('/').pop() || path);
}

function itemsFromDraft(
    draftItems: OrderDraft['items'],
    products: Product[],
): OrderItem[] {
    return draftItems.flatMap((entry) => {
        const found = products.find(
            (candidate) => candidate.id === entry.productId,
        );

        return found
            ? [
                  {
                      uid: newUid(),
                      product: found,
                      sizes: normalizeSizes(
                          entry.sizes,
                          sizeCodes(found.sizes),
                      ),
                      players: entry.players ?? null,
                  },
              ]
            : [];
    });
}

export default function OrderForm({
    product,
    orderToEdit,
    products = [],
    design = null,
    productId = null,
    needsPhone = false,
}: {
    product?: Product | null;
    orderToEdit?: any;
    products?: Product[];
    design?: StudioDesign | null;
    productId?: string | null;
    needsPhone?: boolean;
}) {
    const { shop } = usePage().props;
    const scope = draftScope(orderToEdit?.id ? String(orderToEdit.id) : null);
    // The product in the address: the cut they picked, or the one the designer sends them back to.
    const asked =
        productId ||
        (typeof window === 'undefined'
            ? null
            : new URLSearchParams(window.location.search).get('product'));
    // Written just before the designer visit, so it is only here when the customer came back from it.
    const [draft] = useState(() => {
        const left = typeof window === 'undefined' ? null : readDraft(scope);

        return left && (orderToEdit || draftMatches(left, asked)) ? left : null;
    });
    const [color] = useState('#ffffff');
    const [trimColor, setTrimColor] = useState(
        draft?.trimColor === '#000000' ? '#000000' : '#ffffff',
    );
    const [designFile, setDesignFile] = useState<File | null>(null);
    // A design saved in the studio. It is one of two artwork sources; an uploaded file replaces it and the other way round.
    const [studio, setStudio] = useState<StudioDesign | null>(design);
    const studioSheet = studio?.previewLayout === 'sheet';
    const [designUrl, setDesignUrl] = useState<string | null>(
        design?.preview ||
            orderToEdit?.design_vector_raster_path ||
            orderToEdit?.design_file_path ||
            null,
    );
    const [fileName, setFileName] = useState<string | null>(
        design
            ? null
            : orderToEdit?.design_vector_path ||
                  orderToEdit?.design_file_path ||
                  null,
    );
    const [vectorFile, setVectorFile] = useState<File | null>(null);
    const [vectorRemoved, setVectorRemoved] = useState(false);
    const [designRemoved, setDesignRemoved] = useState(false);
    // Every drawn page of an uploaded vector file. Sleeves are often on a later page than the body.
    const [rasterUrls, setRasterUrls] = useState<string[]>(
        !design && orderToEdit?.design_vector_raster_path
            ? [orderToEdit.design_vector_raster_path]
            : [],
    );
    // The file those pages were drawn from. The designer keeps it, so the shop prints from it.
    const [original, setOriginal] = useState<string | null>('order');
    const [shirtLayout, setShirtLayout] = useState<PrintLayout>(
        studioSheet ? 'sheet' : 'full',
    );
    const [mapSleeves, setMapSleeves] = useState(studioSheet);
    const [collarUrl, setCollarUrl] = useState<string | null>(null);
    const [fileError, setFileError] = useState<string | null>(null);
    // "Order it again" can point at a cut the shop has since stopped taking.
    const [notice, setNotice] = useState<string | null>(() =>
        !orderToEdit &&
        asked &&
        products.length > 0 &&
        !products.some((item) => item.id === asked)
            ? `The cut you picked is not taking orders right now, so this form starts with ${products[0].name}.`
            : null,
    );
    const isMobile = useIsMobile();
    const [showPreview, setShowPreview] = useState(false);
    const [submitErrors, setSubmitErrors] = useState<string[]>([]);
    const [fileProgress, setFileProgress] = useState<{
        label: string;
        percent: number | null;
    } | null>(null);
    const [submitPercent, setSubmitPercent] = useState<number | null>(null);
    const previewToken = useRef(0);
    const fileJob = useRef(0);
    const uploadAbort = useRef<AbortController | null>(null);
    const draftRestored = useRef(false);

    /** Finds the garment pieces in a print file and lays each on its part of the shirt. A single picture stays as it is. */
    const placePieces = (
        url: string,
        pages: string[] = [],
        onPlace?: (done: number, total: number) => void,
    ) => {
        const token = previewToken.current + 1;
        previewToken.current = token;

        // The product's pattern says where each piece's cut line belongs on the 3D shirt.
        const pattern = modelPath
            ? loadGarmentTemplate(modelPath).catch(() => null)
            : Promise.resolve(null);

        return pattern
            .then((template) =>
                composeSheetPreview(
                    pages.length > 1 ? pages : url,
                    onPlace,
                    template,
                ),
            )
            .then((atlas) => {
                if (token !== previewToken.current || !atlas) {
                    return;
                }

                setDesignUrl(atlas);
                setShirtLayout('sheet');
                setMapSleeves(true);
            })
            .catch(() => undefined);
    };

    const showOnShirt = (
        url: string,
        pages: string[] = [],
        onPlace?: (done: number, total: number) => void,
    ) => {
        setDesignUrl(url);
        setShirtLayout('full');
        setMapSleeves(false);
        setCollarUrl(null);

        return placePieces(url, pages, onPlace);
    };
    const [orderName, setOrderName] = useState(
        draft?.orderName ?? orderToEdit?.order_name ?? '',
    );
    const [fulfilment, setFulfilment] = useState<'pickup' | 'delivery'>(
        (draft?.fulfilment ?? orderToEdit?.fulfilment) === 'delivery'
            ? 'delivery'
            : 'pickup',
    );
    const [deliveryAddress, setDeliveryAddress] = useState<string>(
        draft?.deliveryAddress ?? orderToEdit?.delivery_address ?? '',
    );
    const [notes, setNotes] = useState(
        draft?.notes ?? orderToEdit?.notes ?? '',
    );
    const [dueDate, setDueDate] = useState<string | null>(
        draft
            ? draft.dueDate
            : orderToEdit?.due_date
              ? String(orderToEdit.due_date).slice(0, 10)
              : null,
    );
    const [dragging, setDragging] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [showPicker, setShowPicker] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);

    // Resolve initial product
    const getInitialProduct = (): Product | undefined => {
        if (product) {
            return product;
        }

        if (asked) {
            const found = products.find((item) => item.id === asked);

            if (found) {
                return found;
            }
        }

        return products[0];
    };

    const initialProduct = getInitialProduct();
    const [orderItems, setOrderItems] = useState<OrderItem[]>(() => {
        if (!initialProduct) {
            return [];
        }

        const kept = draft ? itemsFromDraft(draft.items, products) : [];

        return kept.length > 0
            ? kept
            : buildInitialItems(initialProduct, orderToEdit, products);
    });
    const modelPath = orderItems[0]?.product?.modelPath || null;

    // Leaving by a link or a reload loses the form, so ask first, but only when there is something to lose:
    // what a new form or the saved order already says is not. The designer hand-off saves a draft and is let through.
    const entered = JSON.stringify([
        orderItems.map((item) => [
            item.product.id,
            sumSizes(item.sizes),
            item.players && realPlayers(item.players),
        ]),
        orderName.trim(),
        notes.trim(),
        dueDate,
        fulfilment,
        deliveryAddress.trim(),
    ]);
    const [untouched] = useState(entered);
    const unsaved =
        !processing &&
        (entered !== untouched ||
            draft !== null ||
            designFile !== null ||
            designRemoved ||
            (studio?.id ?? null) !== (orderToEdit?.design_id ?? null));
    const leaveMessage = orderToEdit
        ? 'Leave this page? Your changes to this order have not been sent.'
        : 'Leave this page? Your order has not been sent and what you entered will be lost.';
    const allowLeave = useLeaveWarning(unsaved, leaveMessage);

    // The player whose shirt is on the preview, as [order line, row]. Null shows the design's own sample.
    const [shownPlayer, setShownPlayer] = useState<[string, number] | null>(
        null,
    );
    const sampleKit = studio?.elements ? teamKitOf(studio.elements) : null;
    const squad = orderItems.flatMap((item) =>
        (item.players ?? []).flatMap((player, row) =>
            isBlank(player) ? [] : [{ uid: item.uid, row, player }],
        ),
    );
    const shownAt = squad.findIndex(
        ({ uid, row }) => uid === shownPlayer?.[0] && row === shownPlayer[1],
    );
    const shownName = shownAt < 0 ? null : squad[shownAt].player.name;
    const shownNumber = shownAt < 0 ? null : squad[shownAt].player.number;
    const stepPlayer = (step: number) => {
        const next =
            squad[
                shownAt < 0
                    ? step > 0
                        ? 0
                        : squad.length - 1
                    : (shownAt + step + squad.length) % squad.length
            ];
        setShownPlayer([next.uid, next.row]);
    };

    // Paint a studio design from its elements so the collar panel and the sleeves are on the shirt too.
    useEffect(() => {
        if (
            !studio ||
            studio.previewLayout !== 'sheet' ||
            !Array.isArray(studio.elements)
        ) {
            return;
        }

        const token = previewToken.current + 1;
        previewToken.current = token;
        const elements = studio.elements;
        void loadGarmentTemplate(modelPath || DEFAULT_MODEL_PATH)
            .then((template) =>
                composeDesignerPreview(
                    template,
                    shownName === null || shownNumber === null
                        ? elements
                        : withPlayer(
                              elements,
                              { name: shownName, number: shownNumber },
                              panelById(template, 'back'),
                          ),
                    studio.shirtColor || '#ffffff',
                    1024,
                    'image/jpeg',
                    studio.partColors,
                ),
            )
            .then((preview) => {
                if (token !== previewToken.current) {
                    return;
                }

                setDesignUrl(preview.atlas);
                setShirtLayout('sheet');
                setMapSleeves(true);
                setCollarUrl(preview.collar);
            })
            .catch(() => undefined);
    }, [studio, modelPath, shownName, shownNumber]);

    // An order opened for editing already has its file. Its pieces are placed as they were when it was uploaded; without
    // this the flat print file would be stretched over the shirt.
    useEffect(() => {
        if (!design && designUrl && isImagePreview(designUrl)) {
            void placePieces(designUrl);
        }
        // Only for the file the page opened with. Later files place themselves.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ── Derived totals ──────────────────────────────────────────────────────
    const totalQty = orderItems.reduce(
        (total, item) => total + sumSizes(item.sizes),
        0,
    );
    // An estimate worked out the way the server does it. The server prices the order from the catalog
    // when it is submitted, and its figure is the one that counts.
    const {
        total: subtotal,
        deposit,
        remaining,
    } = estimateOrder(
        orderItems.map((item) => ({
            unitPrice: item.product.basePrice,
            subtotalSen: subtotalSen(
                item.product.basePrice,
                item.product.sizes,
                item.sizes,
            ),
            quantity: sumSizes(item.sizes),
            depositRate: item.product.depositRate,
        })),
    );
    const depositPercent =
        subtotal > 0 ? Math.round((deposit / subtotal) * 100) : 0;
    const listNeedsFixing = orderItems.some(
        (item) =>
            item.players !== null &&
            checkPlayers(item.players, sizeCodes(item.product.sizes)).blocking
                .length > 0,
    );
    const canCheckout =
        totalQty > 0 &&
        dueDate !== null &&
        !needsPhone &&
        (fulfilment === 'pickup' || deliveryAddress.trim() !== '') &&
        orderItems.every((it) => sumSizes(it.sizes) > 0) &&
        !listNeedsFixing;

    // ── Handlers ────────────────────────────────────────────────────────────
    const handleFile = (f?: File) => {
        if (!f) {
            return;
        }

        const isVector = VECTOR_EXT.test(f.name);

        if (!isVector && !IMAGE_TYPES.includes(f.type)) {
            setFileError(
                `${f.name} is not a type the shop can print from. Use PNG, JPG, WebP, AI, PDF, EPS or SVG. A phone photo saved as HEIC needs exporting as JPG first.`,
            );

            return;
        }

        if (f.size > (isVector ? VECTOR_MAX_BYTES : IMAGE_MAX_BYTES)) {
            setFileError(
                `${f.name} is too big. Pictures can be up to 15 MB and AI, PDF, EPS or SVG files up to 50 MB. Export a smaller file.`,
            );

            return;
        }

        fileJob.current += 1;
        const job = fileJob.current;
        uploadAbort.current?.abort();
        // An upload replaces a design made in the studio. The preview token drops any studio paint still in flight.
        previewToken.current += 1;
        setStudio(null);
        setCollarUrl(null);
        setFileError(null);
        setNotice(null);
        setFileName(f.name);
        setDesignRemoved(false);
        const stillCurrent = () => fileJob.current === job;

        if (isVectorFile(f)) {
            const controller = new AbortController();
            uploadAbort.current = controller;
            setVectorFile(f);
            setVectorRemoved(false);
            setFileProgress({ label: 'Uploading', percent: 0 });
            void rasterizeForPreview(
                f,
                (progress) => {
                    if (!stillCurrent()) {
                        return;
                    }

                    setFileProgress({
                        label: progress.label,
                        percent: progress.percent,
                    });
                },
                controller.signal,
            )
                .then(async (preview) => {
                    if (!stillCurrent()) {
                        return;
                    }

                    const rasterFile = new File(
                        [preview.blob],
                        `${f.name}.png`,
                        { type: 'image/png' },
                    );
                    setDesignFile(rasterFile);
                    setRasterUrls(preview.pageUrls);
                    setOriginal(preview.original);
                    await showOnShirt(
                        objectUrl(preview.blob),
                        preview.pageUrls,
                        (done, total) => {
                            if (!stillCurrent()) {
                                return;
                            }

                            setFileProgress({
                                label: 'Placing the pieces',
                                percent:
                                    80 +
                                    Math.round(
                                        (done / Math.max(1, total)) * 20,
                                    ),
                            });
                        },
                    );
                })
                .catch((error: unknown) => {
                    if (
                        !stillCurrent() ||
                        (error instanceof DOMException &&
                            error.name === 'AbortError')
                    ) {
                        return;
                    }

                    setDesignFile(f);
                    setDesignUrl(null);
                    setShirtLayout('full');
                    setMapSleeves(false);
                    setRasterUrls([]);
                    const message = error instanceof Error ? error.message : '';
                    setFileError(
                        message ||
                            'A preview of this file could not be drawn. The original is still saved for the shop.',
                    );
                })
                .finally(() => {
                    if (stillCurrent()) {
                        setFileProgress(null);
                    }
                });

            return;
        }

        setDesignFile(f);
        setVectorFile(null);
        setVectorRemoved(true);
        setRasterUrls([]);

        if (f.type.startsWith('image/')) {
            const slow = window.setTimeout(() => {
                if (stillCurrent()) {
                    setFileProgress({
                        label: 'Preparing the preview',
                        percent: null,
                    });
                }
            }, 400);
            void showOnShirt(objectUrl(f), [], (done, total) => {
                if (!stillCurrent()) {
                    return;
                }

                setFileProgress({
                    label: 'Placing the pieces',
                    percent: Math.round((done / Math.max(1, total)) * 100),
                });
            }).finally(() => {
                window.clearTimeout(slow);

                if (stillCurrent()) {
                    setFileProgress(null);
                }
            });
        } else {
            setDesignUrl(null);
            setShirtLayout('full');
            setMapSleeves(false);
            setFileProgress(null);
        }
    };

    const handleSizeChange = (uid: string, size: BulkSize, val: number) => {
        setOrderItems((prev) =>
            prev.map((it) =>
                it.uid === uid
                    ? { ...it, sizes: { ...it.sizes, [size]: val } }
                    : it,
            ),
        );
    };

    const handlePlayersChange = (uid: string, players: Player[] | null) => {
        setOrderItems((prev) =>
            prev.map((it) =>
                it.uid === uid
                    ? {
                          ...it,
                          players,
                          // Going back to quantities keeps what the list added up to.
                          sizes: players
                              ? countSizes(players, sizeCodes(it.product.sizes))
                              : it.sizes,
                      }
                    : it,
            ),
        );
    };

    const handleRemoveItem = (uid: string) => {
        setOrderItems((prev) => prev.filter((it) => it.uid !== uid));
    };

    const handleAddProduct = (p: Product) => {
        setOrderItems((prev) => [
            ...prev,
            {
                uid: newUid(),
                product: p,
                sizes: emptyQtys(sizeCodes(p.sizes)),
                players: null,
            },
        ]);
    };

    const removeStudio = () => {
        previewToken.current += 1;
        setStudio(null);
        setDesignUrl(null);
        setShirtLayout('full');
        setMapSleeves(false);
        setCollarUrl(null);
        setDesignRemoved(true);
    };

    const removeUpload = () => {
        fileJob.current += 1;
        uploadAbort.current?.abort();
        previewToken.current += 1;
        setFileProgress(null);

        if (designUrl?.startsWith('blob:')) {
            URL.revokeObjectURL(designUrl);
        }

        setFileName(null);
        setDesignFile(null);
        setDesignUrl(null);
        setShirtLayout('full');
        setMapSleeves(false);
        setDesignRemoved(true);
        setVectorFile(null);
        setVectorRemoved(true);
        setRasterUrls([]);
    };

    // The designer is another page. Keep the form, and any uploaded file, so Back or Save returns to it intact.
    const stashForDesigner = async () => {
        allowLeave();
        const upload = vectorFile ?? designFile;

        writeDraft(scope, {
            savedAt: Date.now(),
            orderName,
            notes,
            dueDate,
            trimColor,
            fulfilment,
            deliveryAddress,
            product: asked,
            items: orderItems.map((item) => ({
                productId: item.product.id,
                sizes: item.sizes,
                players: item.players,
                name: item.product.name,
                codes: sizeCodes(item.product.sizes),
            })),
            hadFile: upload !== null,
        });

        if (upload) {
            await saveFiles(scope, {
                design: vectorFile ? null : designFile,
                vector: vectorFile,
            });
        } else {
            await deleteFiles(scope);
        }
    };

    // Coming back from the designer: put the file back, unless a new design now takes its place.
    useEffect(() => {
        if (!draft || draftRestored.current) {
            return;
        }

        draftRestored.current = true;
        // A design the order did not already have means the customer saved something new in the studio.
        const replaced =
            design !== null &&
            String(orderToEdit?.design_id ?? '') !== design.id;

        void (async () => {
            const files =
                draft.hadFile && !replaced ? await takeFiles(scope) : null;
            clearDraft(scope);
            const upload = files?.vector ?? files?.design ?? null;

            if (upload) {
                handleFile(upload);
                setNotice(
                    'Welcome back. Your order details and uploaded file were kept.',
                );
            } else if (draft.hadFile && !replaced) {
                setFileError(
                    'Your uploaded file could not be kept while you were in the designer. Please attach it again.',
                );
                setNotice('Welcome back. Your order details were kept.');
            } else {
                setNotice(
                    replaced
                        ? 'Design added. Your order details were kept.'
                        : 'Welcome back. Your order details were kept.',
                );
            }
        })();
        // The draft is read once on mount.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const submitOrder = async () => {
        if (!canCheckout) {
            return;
        }

        setProcessing(true);
        setFileError(null);
        setSubmitErrors([]);

        // Only what the customer chose goes up. The server prices the order from the catalog.
        const items = orderItems.map((it) => ({
            product_id: it.product.id,
            sizes: it.sizes,
            // One JSON field, because a field per cell would pass PHP's limit on a big team.
            ...(it.players
                ? { players: JSON.stringify(realPlayers(it.players)) }
                : {}),
        }));

        const payload: Record<string, any> = {
            order_name: orderName.trim() || null,
            due_date: dueDate,
            fulfilment,
            delivery_address:
                fulfilment === 'delivery' ? deliveryAddress.trim() : null,
            notes: notes || null,
            // Only a design that is still attached is sent. Dropping or replacing it must also drop the id,
            // or the server keeps showing the old design.
            design_id: studio?.id ?? null,
            items,
            sheet_removed: false,
            clear_sheet: false,
        };

        if (designRemoved) {
            payload.sheet_removed = true;
        } else if (studio) {
            // The shop files come from the design itself (its millimetre layout), never from the preview picture.
            // A different design than the order already had also clears the older upload's pieces.
            if (
                orderToEdit &&
                String(orderToEdit.design_id ?? '') !== studio.id
            ) {
                payload.sheet_removed = true;
            }
        } else if (vectorFile) {
            if (designFile) {
                payload.design_file = designFile;
            }

            payload.design_vector = vectorFile;
            payload.clear_sheet = true;
        } else if (designUrl) {
            try {
                const printed = await shopLayout(
                    designUrl,
                    modelPath,
                    fileName,
                );

                if (designFile) {
                    payload.design_file = designFile;
                }

                payload.design_print = new File(
                    [printed.svg],
                    'print-layout.svg',
                    { type: 'image/svg+xml' },
                );
                payload.design_front = new File(
                    [printed.front],
                    'front-piece.png',
                    { type: 'image/png' },
                );
                payload.design_back = new File(
                    [printed.back],
                    'back-piece.png',
                    { type: 'image/png' },
                );
                payload.design_edit = JSON.stringify(printed.edit);
                payload.design_doc = JSON.stringify(printed.doc);
                payload.design_model_path =
                    printed.doc.garment || modelPath || DEFAULT_MODEL_PATH;
                payload.design_panel_labels = JSON.stringify(
                    Object.fromEntries(
                        printed.panels.map((panel) => [panel.id, panel.label]),
                    ),
                );

                for (const panel of printed.panels) {
                    payload[`design_panels[${panel.id}]`] = new File(
                        [panel.svg],
                        `${panel.id}.svg`,
                        { type: 'image/svg+xml' },
                    );
                }

                if (vectorRemoved) {
                    payload.vector_removed = true;
                }
            } catch {
                if (designFile) {
                    payload.design_file = designFile;
                    payload.clear_sheet = true;
                }
            }
        }

        setSubmitPercent(0);
        const options = {
            forceFormData: true,
            onProgress: (progress: { percentage?: number } | undefined) => {
                if (typeof progress?.percentage === 'number') {
                    setSubmitPercent(progress.percentage);
                }
            },
            onSuccess: () => clearDraft(scope),
            // Without this a rejected order just stops spinning and the customer never learns why.
            onError: (errors: Record<string, string>) => {
                const messages = Object.values(errors);
                setSubmitErrors(
                    messages.length > 0
                        ? messages
                        : ['The order could not be sent. Please try again.'],
                );
            },
            onFinish: () => {
                setProcessing(false);
                setSubmitPercent(null);
            },
        };

        if (orderToEdit) {
            router.post(
                `/orders/${orderToEdit.id}`,
                { ...payload, _method: 'put' },
                options,
            );
        } else {
            router.post('/orders', payload, options);
        }
    };

    const leave = () => {
        // Going back in the tab's history is not a visit, so the leave warning does not see it.
        if (unsaved && !window.confirm(leaveMessage)) {
            return;
        }

        allowLeave();
        // An order being edited belongs to its own page, a new one to the catalog.
        goBack(orderToEdit ? `/order-tracking/${orderToEdit.id}` : '/catalog');
    };

    const alreadyAddedIds = orderItems.map((it) => it.product.id);

    // Where the designer sends the customer after Save. Spelled out rather than copied from the address bar,
    // so a leftover ?design= or a hash can never end up in it.
    const firstProduct = orderItems[0]?.product;
    const returnTo = orderToEdit
        ? `/orders/${orderToEdit.id}/edit`
        : `/order-form${firstProduct?.id ? `?product=${encodeURIComponent(firstProduct.id)}` : ''}`;
    const designerProps = {
        orderId: orderToEdit?.id ? String(orderToEdit.id) : undefined,
        designId: studio?.id,
        designName: firstProduct?.name ?? 'Order design',
        modelPath,
        rasterUrls,
        original,
        trimColor,
        returnTo,
        onBeforeOpen: stashForDesigner,
    };
    const artworkLabel = studio
        ? 'Studio design'
        : fileName
          ? baseName(fileName)
          : null;

    if (!initialProduct) {
        return (
            <div className="space-y-4">
                <h1 className="page-title">New Order</h1>
                <p className="text-sm text-muted-foreground">
                    No products are available to order yet.
                </p>
                <button onClick={leave} className="btn-secondary">
                    Back
                </button>
            </div>
        );
    }

    return (
        <div className="space-y-5 pb-24 lg:pb-0">
            {showPicker && (
                <ProductPickerDialog
                    products={products}
                    current={alreadyAddedIds}
                    onSelect={handleAddProduct}
                    onClose={() => setShowPicker(false)}
                />
            )}

            {/* Header */}
            <div className="flex items-center gap-3">
                <button
                    type="button"
                    onClick={leave}
                    aria-label="Back"
                    className="flex size-11 flex-none items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted"
                >
                    <ChevronLeft size={18} />
                </button>
                <div>
                    <h1 className="page-title">
                        {orderToEdit ? 'Edit order' : 'New order'}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        One order can mix different cuts, each with its own
                        sizes.
                    </p>
                </div>
            </div>

            {notice && (
                <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-xl border border-border bg-muted px-4 py-3 text-sm text-primary"
                >
                    <Info
                        size={15}
                        className="mt-0.5 flex-shrink-0 text-primary"
                    />
                    <p className="flex-1">{notice}</p>
                    <button
                        type="button"
                        onClick={() => setNotice(null)}
                        aria-label="Dismiss"
                        className="rounded p-0.5 text-primary hover:bg-secondary"
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            {totalQty > 0 && (
                <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-border bg-card px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] lg:hidden">
                    <div className="min-w-0">
                        <p className="font-mono text-xs text-muted-foreground">
                            {totalQty} pcs · deposit {formatRM(deposit)}
                        </p>
                        <p className="font-mono text-lg leading-tight font-medium">
                            {formatRM(subtotal)}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() =>
                            document
                                .getElementById('order-summary')
                                ?.scrollIntoView({ behavior: 'smooth' })
                        }
                        className="min-h-11 flex-shrink-0 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground"
                    >
                        Review and send
                    </button>
                </div>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                {/* ── Left: Form ── */}
                <div className="space-y-4 lg:col-span-2">
                    <Card className="p-4">
                        <h3 className="mb-1 text-sm font-semibold text-foreground">
                            Order name{' '}
                            <span className="font-normal text-muted-foreground">
                                (Optional)
                            </span>
                        </h3>
                        <p className="mb-3 text-xs text-muted-foreground">
                            A short title you and the tailor can recognize. The
                            order number is assigned automatically.
                        </p>
                        <input
                            value={orderName}
                            onChange={(e) =>
                                setOrderName(e.target.value.slice(0, 80))
                            }
                            aria-label="Order name"
                            placeholder="Friday team jerseys"
                            className="w-full rounded-lg border border-input bg-[var(--field)] px-3 py-2.5 text-sm focus:border-ring focus:outline-none"
                        />
                    </Card>

                    {/* Per-product size cards */}
                    {orderItems.map((item, index) => (
                        <OrderItemCard
                            key={item.uid}
                            item={item}
                            index={index}
                            isOnly={orderItems.length === 1}
                            onSizeChange={handleSizeChange}
                            onPlayersChange={handlePlayersChange}
                            ownFile={studio === null && fileName !== null}
                            designed={studio !== null}
                            openDesigner={
                                <OpenDesignerButton
                                    {...designerProps}
                                    teamLine={index}
                                    label={
                                        realPlayers(item.players ?? []).length >
                                        0
                                            ? 'Edit in the designer'
                                            : 'Add players in the designer'
                                    }
                                    variant={
                                        realPlayers(item.players ?? []).length >
                                        0
                                            ? 'outline'
                                            : 'primary'
                                    }
                                />
                            }
                            onRemove={handleRemoveItem}
                        />
                    ))}

                    {/* Add Another Product */}
                    <button
                        onClick={() => setShowPicker(true)}
                        className="group flex w-full items-center justify-center gap-2.5 rounded-xl border-2 border-dashed border-input py-3.5 text-sm font-semibold text-primary transition-all hover:border-ring hover:bg-muted"
                    >
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-secondary transition-colors group-hover:bg-accent">
                            <Plus size={13} />
                        </div>
                        Add Another Product Type
                    </button>

                    {/* Due Date */}
                    <Card className="p-4">
                        <div className="mb-1 flex items-start justify-between">
                            <div>
                                <h3 className="text-sm font-semibold text-foreground">
                                    Expected Due Date{' '}
                                    <span className="text-red-500">*</span>
                                </h3>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                    When do you need it? This is the date you
                                    will collect it, or the day it should be
                                    delivered.
                                </p>
                            </div>
                            {dueDate && (
                                <button
                                    onClick={() => setDueDate(null)}
                                    className="text-xs text-muted-foreground transition-colors hover:text-red-500"
                                >
                                    Clear
                                </button>
                            )}
                        </div>
                        <div className="mt-3">
                            <label htmlFor="due-date" className="sr-only">
                                Due date
                            </label>
                            <input
                                id="due-date"
                                type="date"
                                value={dueDate ?? ''}
                                min={addDays(shop.today, shop.minLeadDays)}
                                max={addDays(shop.today, shop.maxLeadDays)}
                                onChange={(e) =>
                                    setDueDate(e.target.value || null)
                                }
                                className="min-h-11 w-full rounded-md border border-input bg-card px-3 text-base sm:w-64"
                            />
                            <p className="mt-2 text-xs text-muted-foreground">
                                The earliest date is{' '}
                                {formatDueDate(
                                    addDays(shop.today, shop.minLeadDays),
                                    false,
                                )}
                                . The shop needs at least {shop.minLeadDays}{' '}
                                days.
                            </p>
                        </div>
                        {!dueDate && (
                            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                                <AlertTriangle size={12} /> Choose a date to
                                send the order.
                            </p>
                        )}
                    </Card>

                    {needsPhone && (
                        <div className="rounded-xl border border-border bg-muted p-3 text-sm text-foreground">
                            The shop needs a phone number to reach you about
                            your order.{' '}
                            <button
                                type="button"
                                onClick={async () => {
                                    await stashForDesigner();
                                    router.visit('/settings/profile');
                                }}
                                className="font-semibold underline"
                            >
                                Add it to your profile
                            </button>
                            . Your order is saved while you do. Use Back to
                            return.
                        </div>
                    )}

                    <Card className="p-4">
                        <h3 className="mb-3 text-sm font-semibold text-foreground">
                            Pickup or delivery
                        </h3>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {(
                                [
                                    ['pickup', 'Collect from the shop'],
                                    ['delivery', 'Deliver to me'],
                                ] as const
                            ).map(([value, label]) => (
                                <label
                                    key={value}
                                    className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm ${fulfilment === value ? 'border-ring bg-muted' : 'border-border'}`}
                                >
                                    <input
                                        type="radio"
                                        name="fulfilment"
                                        checked={fulfilment === value}
                                        onChange={() => setFulfilment(value)}
                                        className="accent-primary"
                                    />
                                    {label}
                                </label>
                            ))}
                        </div>
                        {fulfilment === 'delivery' && (
                            <>
                                <textarea
                                    value={deliveryAddress}
                                    onChange={(e) =>
                                        setDeliveryAddress(e.target.value)
                                    }
                                    rows={3}
                                    maxLength={500}
                                    aria-label="Delivery address"
                                    placeholder="Delivery address"
                                    className="mt-3 w-full resize-none rounded-lg border border-input bg-[var(--field)] px-3 py-2.5 text-sm focus:outline-none"
                                />
                                <p className="mt-1 text-xs text-muted-foreground">
                                    The shop may add a delivery fee when it
                                    accepts your order.
                                </p>
                            </>
                        )}
                    </Card>

                    {/* Artwork: design it in the studio, or upload a finished file */}
                    <Card className="p-4">
                        <h3 className="mb-1 text-sm font-semibold text-foreground">
                            Artwork{' '}
                            <span className="font-normal text-muted-foreground">
                                (Optional)
                            </span>
                        </h3>
                        <p className="mb-3 text-xs text-muted-foreground">
                            Design it in the studio, or upload a finished file.
                            The shop print files are made from whichever you
                            use, and a new choice replaces the old one.
                        </p>

                        {studio ? (
                            <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/60 p-3 sm:flex-row sm:items-center">
                                <div className="h-24 w-[72px] flex-shrink-0 overflow-hidden rounded-lg border border-border bg-card">
                                    <img
                                        src={studio.preview}
                                        alt="Front of your studio design"
                                        className={
                                            studioSheet
                                                ? 'h-[200%] w-[200%] max-w-none'
                                                : 'h-full w-full object-contain'
                                        }
                                    />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-semibold text-foreground">
                                        {studio.name || 'Studio design'}
                                    </p>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        Designed in the studio
                                        {Array.isArray(studio.elements)
                                            ? ` · ${studio.elements.length} element${studio.elements.length === 1 ? '' : 's'}`
                                            : ''}
                                    </p>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        The shop receives the print layout saved
                                        with this design.
                                    </p>
                                </div>
                                <div className="flex flex-shrink-0 items-center gap-3 sm:flex-col sm:items-stretch sm:gap-1.5">
                                    <OpenDesignerButton
                                        {...designerProps}
                                        designId={studio.id}
                                        label="Edit design"
                                        variant="outline"
                                    />
                                    <button
                                        type="button"
                                        onClick={removeStudio}
                                        className="text-xs text-red-500 hover:underline"
                                    >
                                        Remove design
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <>
                                {/* Empty, the whole box is the button. With a file in it, the buttons inside are. */}
                                <div
                                    role={fileName ? undefined : 'button'}
                                    tabIndex={fileName ? undefined : 0}
                                    onKeyDown={(e) => {
                                        if (
                                            !fileName &&
                                            (e.key === 'Enter' || e.key === ' ')
                                        ) {
                                            e.preventDefault();
                                            fileRef.current?.click();
                                        }
                                    }}
                                    onDragOver={(e) => {
                                        e.preventDefault();
                                        setDragging(true);
                                    }}
                                    onDragLeave={() => setDragging(false)}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        setDragging(false);
                                        handleFile(e.dataTransfer.files[0]);
                                    }}
                                    onClick={() => {
                                        if (!fileName) {
                                            fileRef.current?.click();
                                        }
                                    }}
                                    className={`${fileName ? '' : 'cursor-pointer'} rounded-xl border-2 border-dashed p-7 text-center transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${dragging ? 'scale-[1.01] border-primary bg-accent' : 'border-border hover:border-ring hover:bg-muted/30'}`}
                                >
                                    <input
                                        ref={fileRef}
                                        type="file"
                                        className="hidden"
                                        onChange={(e) => {
                                            handleFile(e.target.files?.[0]);
                                            // Picking the same file again after removing it must still fire.
                                            e.target.value = '';
                                        }}
                                        accept="image/png,image/jpeg,image/webp,.pdf,.ai,.eps,.svg"
                                    />
                                    {fileName ? (
                                        <div>
                                            <div className="flex items-center justify-center gap-3">
                                                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary">
                                                    <FileText
                                                        size={16}
                                                        className="text-primary"
                                                    />
                                                </div>
                                                <div className="text-left">
                                                    <p className="text-sm font-semibold break-all text-foreground">
                                                        {baseName(fileName)}
                                                    </p>
                                                    <div className="flex gap-4 text-xs">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                fileRef.current?.click()
                                                            }
                                                            className="min-h-6 text-foreground underline underline-offset-4 pointer-coarse:min-h-11"
                                                        >
                                                            Choose another
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={
                                                                removeUpload
                                                            }
                                                            className="min-h-6 text-destructive hover:underline pointer-coarse:min-h-11"
                                                        >
                                                            Remove
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                            {fileProgress && (
                                                <div className="mx-auto mt-3 max-w-sm">
                                                    <UploadMeter
                                                        label={
                                                            fileProgress.label
                                                        }
                                                        percent={
                                                            fileProgress.percent
                                                        }
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <>
                                            <Upload
                                                size={26}
                                                className={`mx-auto mb-2.5 ${dragging ? 'text-primary' : 'text-muted-foreground'}`}
                                            />
                                            <p className="text-sm font-semibold text-foreground">
                                                <span className="pointer-coarse:hidden">
                                                    Drop your design file here
                                                </span>
                                                <span className="hidden pointer-coarse:inline">
                                                    Tap to choose your design
                                                    file
                                                </span>
                                            </p>
                                            <p className="mt-1 text-xs text-muted-foreground">
                                                <span className="pointer-coarse:hidden">
                                                    or{' '}
                                                    <span className="font-medium text-primary">
                                                        click to browse
                                                    </span>{' '}
                                                    ·{' '}
                                                </span>
                                                PNG, JPG or WebP up to 15 MB;
                                                AI, PDF, EPS or SVG up to 50 MB
                                            </p>
                                            <p className="mt-1 text-xs text-muted-foreground">
                                                A picture is enough. The print
                                                file is made from it. Already
                                                have an Illustrator, PDF or SVG
                                                file? Upload that instead.
                                            </p>
                                        </>
                                    )}
                                </div>

                                <div
                                    className="mt-4 flex items-center gap-3 text-xs text-muted-foreground"
                                    aria-hidden="true"
                                >
                                    <span className="h-px flex-1 bg-border" />
                                    or
                                    <span className="h-px flex-1 bg-border" />
                                </div>
                                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <p className="text-xs text-muted-foreground sm:max-w-sm">
                                        Place text, logos and stickers on each
                                        piece of the garment and watch it on a
                                        3D shirt.
                                        {rasterUrls.length > 0
                                            ? ' Your file opens on the shirt, and the shop prints it in full quality with what you add.'
                                            : fileName
                                              ? ' Saving a design replaces the file above.'
                                              : ''}
                                    </p>
                                    <OpenDesignerButton
                                        {...designerProps}
                                        label={
                                            fileName
                                                ? 'Design in the studio instead'
                                                : 'Design it in the studio'
                                        }
                                        variant={
                                            fileName ? 'outline' : 'primary'
                                        }
                                    />
                                </div>
                            </>
                        )}

                        {fileError && (
                            <p
                                role="alert"
                                className="mt-3 text-xs text-red-600"
                            >
                                {fileError}
                            </p>
                        )}
                        {orderItems.length > 1 && (studio || fileName) && (
                            <p className="mt-3 text-xs text-muted-foreground">
                                Artwork applies to the whole order and is
                                previewed on {orderItems[0].product.name}, the
                                first product.
                            </p>
                        )}
                    </Card>

                    {/* 3D Viewer */}
                    <Card className="p-4">
                        <h3 className="mb-1 text-sm font-semibold text-foreground">
                            3D Viewer{' '}
                            <span className="font-normal text-muted-foreground">
                                (Optional)
                            </span>
                        </h3>
                        <p className="mb-3 text-xs text-muted-foreground">
                            {studio
                                ? 'Your design on the shirt, in the colours you picked in the studio.'
                                : 'See where your artwork sits on the shirt.'}
                        </p>
                        {!studio && (
                            <div className="mb-3">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs text-muted-foreground">
                                        Collar and placket
                                    </span>
                                    {TRIMS.map(([hex, label]) => (
                                        <button
                                            key={hex}
                                            type="button"
                                            aria-pressed={trimColor === hex}
                                            onClick={() => setTrimColor(hex)}
                                            className={`inline-flex min-h-9 items-center gap-2 rounded-md border px-3 text-sm text-foreground pointer-coarse:min-h-11 ${trimColor === hex ? 'border-primary bg-card font-semibold ring-1 ring-primary' : 'border-border bg-muted'}`}
                                        >
                                            <span
                                                aria-hidden="true"
                                                className="h-4 w-4 rounded-full border border-foreground/30"
                                                style={{ background: hex }}
                                            />
                                            {label}
                                        </button>
                                    ))}
                                </div>
                                <p className="mt-2 text-xs text-muted-foreground">
                                    This only changes the preview. Tell the shop
                                    which collar colour you want under Special
                                    Instructions.
                                </p>
                            </div>
                        )}
                        {isMobile && (
                            <button
                                type="button"
                                aria-expanded={showPreview}
                                onClick={() => setShowPreview((v) => !v)}
                                className="btn-secondary w-full"
                            >
                                {showPreview
                                    ? 'Hide the shirt preview'
                                    : 'Preview on the shirt'}
                            </button>
                        )}
                        {squad.length > 0 && (
                            <div className="mt-3">
                                {sampleKit ? (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => stepPlayer(-1)}
                                                aria-label="Previous player"
                                                className="btn-secondary px-3"
                                            >
                                                <ChevronLeft size={16} />
                                            </button>
                                            <p
                                                aria-live="polite"
                                                className="min-w-0 flex-1 truncate text-center text-sm font-semibold text-foreground"
                                            >
                                                {shownAt < 0
                                                    ? `See the shirt of each of the ${squad.length} players`
                                                    : `${squad[shownAt].player.name || 'No name'} · ${squad[shownAt].player.number || 'no number'} · ${squad[shownAt].player.size || 'no size'} (${shownAt + 1} of ${squad.length})`}
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => stepPlayer(1)}
                                                aria-label="Next player"
                                                className="btn-secondary px-3"
                                            >
                                                <ChevronLeft
                                                    size={16}
                                                    className="rotate-180"
                                                />
                                            </button>
                                        </div>
                                        <p className="mt-2 text-xs text-muted-foreground">
                                            {!sampleKit.name
                                                ? 'Your design has a number on the back but no name, so names will not be printed. You can change that in the designer.'
                                                : !sampleKit.number
                                                  ? 'Your design has a name on the back but no number, so numbers will not be printed. You can change that in the designer.'
                                                  : 'Names print in capitals. A long name gets smaller to fit the back.'}
                                        </p>
                                    </>
                                ) : (
                                    <p className="rounded-md border border-border bg-muted px-3 py-2.5 text-sm text-foreground">
                                        {studio
                                            ? 'Your design has no name and number on the back yet. Open the team list in the designer to add them.'
                                            : fileName
                                              ? 'The shop gets your list with your file, and adds the names and numbers by hand.'
                                              : 'Design the shirt in the designer to see each player’s name and number on it.'}
                                    </p>
                                )}
                            </div>
                        )}
                        {(!isMobile || showPreview) && (
                            <ShirtPreview
                                color={color}
                                trimColor={
                                    studio?.partColors?.collar ??
                                    studio?.shirtColor ??
                                    trimColor
                                }
                                designUrl={designUrl}
                                modelPath={modelPath}
                                layout={shirtLayout}
                                mapSleeves={mapSleeves}
                                collarUrl={collarUrl}
                                side={shownAt < 0 ? 'front' : 'back'}
                            />
                        )}
                    </Card>

                    {/* Special Instructions */}
                    <Card className="p-4">
                        <h3 className="mb-1 text-sm font-semibold text-foreground">
                            Special Instructions{' '}
                            <span className="font-normal text-muted-foreground">
                                (Optional)
                            </span>
                        </h3>
                        <p className="mb-3 text-xs text-muted-foreground">
                            Fabric preferences, print placement, color codes, or
                            any other production notes.
                        </p>
                        <textarea
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            maxLength={2000}
                            aria-label="Notes for the tailor"
                            placeholder="e.g. Print on left chest only, Pantone 286 C for the logo, 100% cotton preferred..."
                            rows={4}
                            className="w-full resize-none rounded-lg border border-input bg-[var(--field)] px-3 py-2.5 text-sm transition-all placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/20 focus:outline-none"
                        />
                    </Card>
                </div>

                {/* ── Right: Order Summary ── */}
                <div className="space-y-4">
                    <div id="order-summary" className="scroll-mt-4">
                        <Card className="sticky top-24 p-4">
                            <h3 className="mb-4 text-sm font-bold text-foreground">
                                Order Summary
                            </h3>

                            {/* Per-product breakdown */}
                            {totalQty > 0 ? (
                                <div className="mb-4 space-y-3">
                                    {orderItems.map((item) => {
                                        const qty = sumSizes(item.sizes);

                                        if (qty === 0) {
                                            return null;
                                        }

                                        const itemSubtotal =
                                            subtotalSen(
                                                item.product.basePrice,
                                                item.product.sizes,
                                                item.sizes,
                                            ) / 100;
                                        const activeSizes = sizeCodes(
                                            item.product.sizes,
                                        ).filter((s) => item.sizes[s] > 0);

                                        return (
                                            <div
                                                key={item.uid}
                                                className="overflow-hidden rounded-lg border border-border/60"
                                            >
                                                <div className="flex items-center gap-2 border-b border-border/60 bg-muted/30 px-3 py-2">
                                                    <Package
                                                        size={11}
                                                        className="text-primary"
                                                    />
                                                    <span className="truncate text-xs font-bold text-foreground">
                                                        {item.product.name}
                                                    </span>
                                                    <span className="ml-auto text-xs font-bold text-primary tabular-nums">
                                                        {formatRM(itemSubtotal)}
                                                    </span>
                                                </div>
                                                <div className="space-y-0.5 px-3 py-2">
                                                    {activeSizes.map((s) => (
                                                        <div
                                                            key={s}
                                                            className="flex items-center justify-between py-0.5 text-xs"
                                                        >
                                                            <div className="flex items-center gap-2">
                                                                <span className="flex h-6 w-6 items-center justify-center rounded bg-primary text-[10px] font-bold text-primary-foreground">
                                                                    {s}
                                                                </span>
                                                                <span className="font-medium text-foreground">
                                                                    {
                                                                        item
                                                                            .sizes[
                                                                            s
                                                                        ]
                                                                    }{' '}
                                                                    pcs
                                                                </span>
                                                            </div>
                                                            <span className="text-[10px] text-muted-foreground">
                                                                {formatRM(
                                                                    unitPriceFor(
                                                                        item
                                                                            .product
                                                                            .basePrice,
                                                                        item
                                                                            .product
                                                                            .sizes,
                                                                        s,
                                                                    ),
                                                                )}{' '}
                                                                each
                                                            </span>
                                                            <span className="font-bold text-primary tabular-nums">
                                                                {formatRM(
                                                                    item.sizes[
                                                                        s
                                                                    ] *
                                                                        unitPriceFor(
                                                                            item
                                                                                .product
                                                                                .basePrice,
                                                                            item
                                                                                .product
                                                                                .sizes,
                                                                            s,
                                                                        ),
                                                                )}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="mb-4 flex flex-col items-center rounded-lg bg-muted/50 py-5 text-center">
                                    <Layers
                                        size={22}
                                        className="mb-1.5 text-muted-foreground"
                                    />
                                    <p className="text-xs font-medium text-muted-foreground">
                                        No sizes selected yet
                                    </p>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        Add quantities to the size breakdowns.
                                    </p>
                                </div>
                            )}

                            {/* Totals */}
                            <div className="space-y-2.5 border-t border-border pt-3 text-sm">
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">
                                        Products
                                    </span>
                                    <span className="font-medium text-foreground">
                                        {orderItems.length} type
                                        {orderItems.length > 1 ? 's' : ''}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">
                                        Total pieces
                                    </span>
                                    <span
                                        className={`font-bold tabular-nums ${totalQty > 0 ? 'text-primary' : 'text-muted-foreground'}`}
                                    >
                                        {totalQty} pcs
                                    </span>
                                </div>
                                <div className="flex justify-between gap-3">
                                    <span className="text-muted-foreground">
                                        Artwork
                                    </span>
                                    <span
                                        className={`truncate text-right font-medium ${artworkLabel ? 'text-foreground' : 'text-muted-foreground'}`}
                                        title={artworkLabel ?? undefined}
                                    >
                                        {artworkLabel ?? 'None'}
                                    </span>
                                </div>
                                <div className="flex justify-between border-t border-border pt-2.5">
                                    <span className="font-semibold text-foreground">
                                        Total
                                    </span>
                                    <span className="text-base font-bold text-foreground tabular-nums">
                                        {formatRM(subtotal)}
                                    </span>
                                </div>
                            </div>

                            {totalQty > 0 && (
                                <div className="mt-3 overflow-hidden rounded-xl border border-border">
                                    <div className="bg-primary px-4 py-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-bold text-primary-foreground">
                                                Deposit to pay
                                            </span>
                                            <span className="text-lg font-black text-primary-foreground tabular-nums">
                                                {formatRM(deposit)}
                                            </span>
                                        </div>
                                        <p className="mt-0.5 text-xs text-primary-foreground/85">
                                            {depositPercent}% of the total, paid
                                            after the shop accepts
                                        </p>
                                    </div>
                                    <div className="flex items-center justify-between bg-muted px-4 py-2.5">
                                        <span className="text-xs font-medium text-primary">
                                            Balance when it is ready
                                        </span>
                                        <span className="text-sm font-bold text-primary tabular-nums">
                                            {formatRM(remaining)}
                                        </span>
                                    </div>
                                </div>
                            )}

                            {/* Due date in summary */}
                            {dueDate ? (
                                <div className="mt-3 flex items-center gap-3 rounded-lg border border-border bg-muted/40 px-3.5 py-3">
                                    <Calendar
                                        size={15}
                                        className="flex-shrink-0 text-primary"
                                    />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs text-muted-foreground">
                                            Expected due date
                                        </p>
                                        <p className="mt-0.5 text-xs font-bold text-foreground">
                                            {formatDueDate(dueDate)}
                                        </p>
                                    </div>
                                    {(() => {
                                        const u = dueInfo(
                                            dueDate,
                                            'pending',
                                            shop.today,
                                        );

                                        return u ? (
                                            <span className="flex-shrink-0 rounded-sm bg-secondary px-2 py-0.5 text-xs font-semibold text-foreground">
                                                {u.label}
                                            </span>
                                        ) : null;
                                    })()}
                                </div>
                            ) : (
                                <div className="mt-3 flex items-center gap-2 rounded-lg border border-dashed border-border bg-muted px-3.5 py-3">
                                    <Calendar
                                        size={14}
                                        className="flex-shrink-0 text-muted-foreground"
                                    />
                                    <p className="text-xs font-medium text-foreground">
                                        No due date selected
                                    </p>
                                </div>
                            )}

                            {submitErrors.length > 0 && (
                                <div
                                    role="alert"
                                    className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
                                >
                                    <p className="font-semibold">
                                        The order was not sent.
                                    </p>
                                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                                        {submitErrors.map((message, index) => (
                                            <li key={index}>{message}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={submitOrder}
                                disabled={
                                    !canCheckout ||
                                    processing ||
                                    fileProgress !== null
                                }
                                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:border disabled:border-border disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
                            >
                                {processing
                                    ? submitPercent !== null
                                        ? `Submitting ${submitPercent}%`
                                        : 'Submitting...'
                                    : !orderToEdit
                                      ? 'Send order to the shop'
                                      : orderToEdit.status === 'rejected'
                                        ? 'Send order again'
                                        : 'Save changes'}{' '}
                                <ArrowRight size={15} />
                            </button>
                            {processing && (
                                <UploadMeter
                                    label="Sending the order"
                                    percent={submitPercent}
                                />
                            )}
                            {!canCheckout ? (
                                <p className="mt-1.5 text-center text-xs text-muted-foreground">
                                    {listNeedsFixing
                                        ? 'Fix the team list to continue'
                                        : totalQty === 0
                                          ? 'Enter how many of each size to continue'
                                          : !dueDate
                                            ? 'Choose a due date to continue'
                                            : needsPhone
                                              ? 'Add your phone number to continue'
                                              : fulfilment === 'delivery' &&
                                                  deliveryAddress.trim() === ''
                                                ? 'Enter the delivery address to continue'
                                                : 'Every product needs at least one piece. Remove any you do not want.'}
                                </p>
                            ) : (
                                fileProgress !== null && (
                                    <p className="mt-1.5 text-center text-xs text-muted-foreground">
                                        Preparing your file. You can send the
                                        order in a moment.
                                    </p>
                                )
                            )}
                            <button
                                type="button"
                                onClick={leave}
                                className="mt-2 w-full py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                            >
                                Back
                            </button>
                        </Card>
                    </div>

                    <Card className="p-4">
                        <div className="flex items-start gap-3">
                            <Info
                                size={16}
                                className="mt-0.5 flex-shrink-0 text-primary"
                            />
                            <div>
                                <p className="text-xs font-semibold text-foreground">
                                    How it works
                                </p>
                                <ol className="mt-1.5 list-inside list-decimal space-y-1 text-xs text-muted-foreground">
                                    <li>Submit your order for review</li>
                                    <li>Tailor reviews &amp; confirms</li>
                                    <li>Pay deposit to start production</li>
                                    <li>Collect &amp; pay remaining balance</li>
                                </ol>
                            </div>
                        </div>
                    </Card>
                </div>
            </div>
        </div>
    );
}
