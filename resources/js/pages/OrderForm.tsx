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
    ChevronDown,
    ChevronRight,
    Plus,
    Trash2,
    X,
    Package,
} from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { DEFAULT_MODEL_PATH } from '@/components/apparel/ShirtModel';
import type { PrintLayout } from '@/components/apparel/ShirtModel';
import ShirtViewer from '@/components/apparel/ShirtViewer';
import OpenDesignerButton from '@/components/designer/OpenDesignerButton';
import { composeDesignerPreview } from '@/lib/designer-atlas';
import { loadGarmentTemplate } from '@/lib/garment-template';
import { estimateOrder, formatRM } from '@/lib/money';
import {
    clearDraft,
    deleteFiles,
    draftScope,
    readDraft,
    saveFiles,
    takeFiles,
    writeDraft,
} from '@/lib/order-draft';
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
    sizes: Record<string, number>;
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
                className={`flex h-7 w-7 items-center justify-center rounded-md border text-sm font-semibold transition-all select-none ${
                    value === 0
                        ? 'cursor-not-allowed border-border text-muted-foreground/40'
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
                className={`h-7 w-12 rounded-md border border-transparent bg-transparent text-center text-sm font-bold tabular-nums transition-colors hover:border-border focus:border-indigo-400 focus:bg-card focus:ring-2 focus:ring-indigo-100 focus:outline-none ${active ? 'text-indigo-600' : 'text-foreground'}`}
            />
            <button
                type="button"
                onClick={() => onChange(Math.min(MAX_PER_SIZE, value + 1))}
                aria-label={`One more ${label}`}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-border text-sm font-semibold text-foreground transition-all select-none hover:bg-muted active:scale-95"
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

const MONTHS = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

// Due dates are calendar days, not instants. Building them from local parts keeps the day
// the customer clicked: going through toISOString()/new Date('YYYY-MM-DD') shifts it by the
// UTC offset, so someone in Malaysia who picked the 20th would send the 19th.
function toIsoDate(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${date.getFullYear()}-${month}-${day}`;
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

function urgencyMeta(
    dateStr: string | null,
): { label: string; color: string; bg: string; border: string } | null {
    if (!dateStr) {
        return null;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = fromIsoDate(dateStr);
    const days = Math.round((due.getTime() - today.getTime()) / 86400000);

    if (days < 0) {
        return {
            label: 'Overdue',
            color: 'text-red-700',
            bg: 'bg-red-50',
            border: 'border-red-300',
        };
    }

    if (days <= 7) {
        return {
            label: `${days}d left`,
            color: 'text-red-600',
            bg: 'bg-red-50',
            border: 'border-red-200',
        };
    }

    if (days <= 14) {
        return {
            label: `${days}d left`,
            color: 'text-amber-700',
            bg: 'bg-amber-50',
            border: 'border-amber-200',
        };
    }

    return {
        label: `${days}d left`,
        color: 'text-emerald-700',
        bg: 'bg-emerald-50',
        border: 'border-emerald-200',
    };
}

function CalendarPicker({
    value,
    onChange,
    label = 'Expected Due Date',
    todayIso,
    minDaysFromNow,
    maxDaysFromNow,
}: {
    value: string | null;
    onChange: (iso: string) => void;
    label?: string;
    // The shop's today (Malaysia), from the server, so the browser's clock and timezone do not matter.
    todayIso: string;
    minDaysFromNow: number;
    maxDaysFromNow: number;
}) {
    const [open, setOpen] = useState(false);
    const today = fromIsoDate(todayIso);
    const minDate = new Date(today);
    minDate.setDate(today.getDate() + minDaysFromNow);
    const maxDate = new Date(today);
    maxDate.setDate(today.getDate() + maxDaysFromNow);
    const initView = value ? fromIsoDate(value) : new Date(minDate);
    const [viewYear, setViewYear] = useState(initView.getFullYear());
    const [viewMonth, setViewMonth] = useState(initView.getMonth());
    const triggerRef = useRef<HTMLButtonElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const [style, setStyle] = useState<React.CSSProperties>({});

    const openPicker = () => {
        if (!triggerRef.current) {
            return;
        }

        const r = triggerRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - r.bottom;
        const popH = 320;
        const top = spaceBelow >= popH + 8 ? r.bottom + 6 : r.top - popH - 6;
        const left = Math.min(r.left, window.innerWidth - 280 - 8);
        setStyle({ position: 'fixed', top, left, zIndex: 9999, width: 272 });
        setOpen(true);
    };

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (
                popoverRef.current &&
                !popoverRef.current.contains(e.target as Node) &&
                triggerRef.current &&
                !triggerRef.current.contains(e.target as Node)
            ) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);

        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const prevMonth = () => {
        if (viewMonth === 0) {
            setViewMonth(11);
            setViewYear((y) => y - 1);
        } else {
            setViewMonth((m) => m - 1);
        }
    };
    const nextMonth = () => {
        if (viewMonth === 11) {
            setViewMonth(0);
            setViewYear((y) => y + 1);
        } else {
            setViewMonth((m) => m + 1);
        }
    };

    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [
        ...Array(firstDay).fill(null),
        ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
    ];

    while (cells.length % 7 !== 0) {
        cells.push(null);
    }

    const selectedDate = value ? fromIsoDate(value) : null;
    const isSelected = (d: number) =>
        selectedDate?.getFullYear() === viewYear &&
        selectedDate?.getMonth() === viewMonth &&
        selectedDate?.getDate() === d;
    const isDisabled = (d: number) =>
        new Date(viewYear, viewMonth, d) < minDate ||
        new Date(viewYear, viewMonth, d) > maxDate;
    const isToday = (d: number) => {
        return (
            today.getFullYear() === viewYear &&
            today.getMonth() === viewMonth &&
            today.getDate() === d
        );
    };
    const select = (d: number) => {
        onChange(toIsoDate(new Date(viewYear, viewMonth, d)));
        setOpen(false);
    };
    const displayValue = value ? formatDueDate(value) : null;
    const urgency = urgencyMeta(value);

    return (
        <div>
            <label className="mb-1.5 block text-xs font-semibold text-foreground">
                {label}
            </label>
            <button
                ref={triggerRef}
                type="button"
                onClick={() => (open ? setOpen(false) : openPicker())}
                className={`flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm transition-all ${open ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-border hover:border-indigo-300'} bg-card`}
            >
                <span
                    className={`flex items-center gap-2.5 ${displayValue ? 'text-foreground' : 'text-muted-foreground'}`}
                >
                    <Calendar
                        size={15}
                        className={
                            displayValue
                                ? 'text-indigo-500'
                                : 'text-muted-foreground'
                        }
                    />
                    {displayValue || 'Select a date...'}
                </span>
                {urgency && (
                    <span
                        className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${urgency.color} ${urgency.bg} ${urgency.border}`}
                    >
                        {urgency.label}
                    </span>
                )}
                {!urgency && (
                    <ChevronDown size={14} className="text-muted-foreground" />
                )}
            </button>
            {open && (
                <div
                    ref={popoverRef}
                    style={style}
                    className="overflow-hidden rounded-xl border border-border bg-card shadow-2xl select-none"
                >
                    <div className="flex items-center justify-between border-b border-border bg-muted/30 px-4 py-3">
                        <button
                            onClick={prevMonth}
                            className="rounded-lg p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                            <ChevronLeft size={15} />
                        </button>
                        <span className="text-sm font-bold text-foreground">
                            {MONTHS[viewMonth]} {viewYear}
                        </span>
                        <button
                            onClick={nextMonth}
                            className="rounded-lg p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                            <ChevronRight size={15} />
                        </button>
                    </div>
                    <div className="grid grid-cols-7 px-3 pt-2 pb-1">
                        {WEEKDAYS.map((d) => (
                            <div
                                key={d}
                                className="py-1 text-center text-xs font-semibold text-muted-foreground"
                            >
                                {d}
                            </div>
                        ))}
                    </div>
                    <div className="grid grid-cols-7 gap-y-0.5 px-3 pb-3">
                        {cells.map((d, i) => {
                            if (!d) {
                                return <div key={i} />;
                            }

                            const disabled = isDisabled(d);
                            const selected = isSelected(d);
                            const tod = isToday(d);

                            return (
                                <button
                                    key={i}
                                    disabled={disabled}
                                    onClick={() => select(d)}
                                    className={`h-8 w-full rounded-lg text-xs font-medium transition-all ${
                                        selected
                                            ? 'bg-indigo-600 font-bold text-white shadow-sm'
                                            : disabled
                                              ? 'cursor-not-allowed text-muted-foreground/30'
                                              : tod
                                                ? 'border border-indigo-300 font-bold text-indigo-600 hover:bg-indigo-50'
                                                : 'text-foreground hover:bg-muted'
                                    }`}
                                >
                                    {d}
                                </button>
                            );
                        })}
                    </div>
                    <div className="border-t border-border bg-muted/20 px-4 py-2.5">
                        <p className="text-xs text-muted-foreground">
                            Earliest available:{' '}
                            <span className="font-semibold text-foreground">
                                {minDate.toLocaleDateString('en-MY', {
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric',
                                })}
                            </span>
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
}

// ─── Product Picker Modal ─────────────────────────────────────────────────────

function ProductPickerModal({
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
                className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                onClick={onClose}
            />
            <div className="relative flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-border px-5 py-4">
                    <div>
                        <h2 className="text-sm font-bold text-foreground">
                            Add a Product
                        </h2>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            Select an apparel type to add to this order.
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted"
                    >
                        <X size={16} />
                    </button>
                </div>
                {/* Search */}
                <div className="border-b border-border px-5 py-3">
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search products..."
                        className="w-full rounded-lg border border-border bg-muted px-3 py-2 text-sm transition-all focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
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
                                        ? 'cursor-not-allowed border-indigo-200 bg-indigo-50/50 opacity-60'
                                        : 'border-border hover:border-indigo-300 hover:bg-muted/30 active:scale-[0.99]'
                                }`}
                            >
                                <img
                                    src={p.image}
                                    alt={p.name}
                                    className="h-12 w-12 flex-shrink-0 rounded-lg bg-slate-100 object-cover"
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
                                    <span className="flex-shrink-0 rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-600">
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
            </div>
        </div>
    );
}

// ─── Per-Item Size Card ───────────────────────────────────────────────────────

function OrderItemCard({
    item,
    index,
    isOnly,
    onSizeChange,
    onRemove,
}: {
    item: OrderItem;
    index: number;
    isOnly: boolean;
    onSizeChange: (uid: string, size: BulkSize, val: number) => void;
    onRemove: (uid: string) => void;
}) {
    const { product, sizes } = item;
    const totalQty = sumSizes(sizes);
    const codes = sizeCodes(product.sizes);
    const activeLines = codes.filter((s) => sizes[s] > 0);

    return (
        <Card className="overflow-hidden">
            {/* Product header */}
            <div
                className={`flex items-center gap-3 border-b border-border px-5 py-3.5 ${index === 0 ? 'bg-indigo-50/40' : 'bg-muted/20'}`}
            >
                <img
                    src={product.image}
                    alt={product.name}
                    className="h-10 w-10 flex-shrink-0 rounded-lg bg-slate-100 object-cover"
                />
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
                    {totalQty > 0 && (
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
                            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600"
                            title="Remove this product"
                        >
                            <Trash2 size={14} />
                        </button>
                    )}
                </div>
            </div>

            {/* Size rows */}
            <div className="divide-y divide-border">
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
                            className={`flex items-center px-5 py-3 transition-colors ${active ? 'bg-indigo-50/60' : 'hover:bg-muted/20'}`}
                        >
                            <div className="flex w-16 items-center">
                                <div
                                    className={`flex h-9 w-9 items-center justify-center rounded-lg border-2 text-sm font-bold transition-all ${active ? 'border-indigo-400 bg-indigo-500 text-white shadow-sm shadow-indigo-100' : 'border-border bg-background text-muted-foreground'}`}
                                >
                                    {size}
                                </div>
                            </div>
                            <div className="hidden min-w-0 flex-1 px-4 sm:block">
                                <p
                                    className={`text-xs font-medium transition-colors ${active ? 'text-indigo-700' : 'text-muted-foreground'}`}
                                >
                                    {chest ?? `Size ${size}`}
                                </p>
                                {active && (
                                    <p className="mt-0.5 text-xs font-medium text-indigo-500">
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
                                {active ? (
                                    <span className="w-16 text-right text-xs font-semibold text-indigo-600 tabular-nums">
                                        {formatRM(lineTotal)}
                                    </span>
                                ) : (
                                    <span className="w-14" />
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Item footer total */}
            <div
                className={`flex items-center justify-between border-t-2 px-5 py-3 transition-colors ${totalQty > 0 ? 'border-indigo-200 bg-indigo-50' : 'border-border bg-muted/20'}`}
            >
                <div
                    className={`flex items-center gap-2 text-sm font-bold ${totalQty > 0 ? 'text-indigo-700' : 'text-muted-foreground'}`}
                >
                    <Layers size={14} />{' '}
                    {totalQty > 0 ? `${totalQty} pcs` : 'No sizes selected'}
                </div>
                {totalQty > 0 && (
                    <div className="flex items-center gap-1.5">
                        {activeLines.map((s) => (
                            <span
                                key={s}
                                className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-700"
                            >
                                {s}: {sizes[s]}
                            </span>
                        ))}
                        <span className="ml-2 text-sm font-bold text-indigo-700 tabular-nums">
                            {formatRM(
                                subtotalSen(
                                    product.basePrice,
                                    product.sizes,
                                    sizes,
                                ) / 100,
                            )}
                        </span>
                    </div>
                )}
            </div>

            {totalQty === 0 && (
                <div className="flex items-center gap-2.5 border-t border-amber-100 bg-amber-50 px-5 py-3">
                    <AlertTriangle
                        size={13}
                        className="flex-shrink-0 text-amber-500"
                    />
                    <p className="text-xs text-amber-700">
                        Add at least one size for this product, or remove it
                        from the order.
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
            };
        });
    }

    // Legacy single-product or fresh start
    return [
        {
            uid: newUid(),
            product,
            sizes: normalizeSizes(orderToEdit?.sizes, sizeCodes(product.sizes)),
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
    elements?: DesignElement[];
};

const MAX_UPLOAD_BYTES = 300 * 1024 * 1024;

function baseName(path: string): string {
    return decodeURIComponent(path.split('?')[0].split('/').pop() || path);
}

function itemsFromDraft(
    draftItems: { productId: string; sizes: Record<string, number> }[],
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
    // Written just before the designer visit, so it is only here when the customer came back from it.
    const [draft] = useState(() =>
        typeof window === 'undefined' ? null : readDraft(scope),
    );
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
    const [rasterUrl, setRasterUrl] = useState<string | null>(
        design ? null : (orderToEdit?.design_vector_raster_path ?? null),
    );
    const [shirtLayout, setShirtLayout] = useState<PrintLayout>(
        studioSheet ? 'sheet' : 'full',
    );
    const [mapSleeves, setMapSleeves] = useState(studioSheet);
    const [collarUrl, setCollarUrl] = useState<string | null>(null);
    const [fileError, setFileError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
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

    const showOnShirt = (
        url: string,
        pages: string[] = [],
        onPlace?: (done: number, total: number) => void,
    ) => {
        const token = previewToken.current + 1;
        previewToken.current = token;
        setDesignUrl(url);
        setShirtLayout('full');
        setMapSleeves(false);
        setCollarUrl(null);

        return composeSheetPreview(pages.length > 1 ? pages : url, onPlace)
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
    const [orderName, setOrderName] = useState(
        draft?.orderName ?? orderToEdit?.order_name ?? '',
    );
    const [fulfilment, setFulfilment] = useState<'pickup' | 'delivery'>(
        orderToEdit?.fulfilment === 'delivery' ? 'delivery' : 'pickup',
    );
    const [deliveryAddress, setDeliveryAddress] = useState<string>(
        orderToEdit?.deliveryAddress ?? '',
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

        const params = new URLSearchParams(window.location.search);
        const requested = productId || params.get('product');

        if (requested) {
            const found = products.find((item) => item.id === requested);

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

        void loadGarmentTemplate(modelPath || DEFAULT_MODEL_PATH)
            .then((template) =>
                composeDesignerPreview(
                    template,
                    studio.elements as DesignElement[],
                    studio.shirtColor || '#ffffff',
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
    }, [studio, modelPath]);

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
    const canCheckout =
        totalQty > 0 &&
        dueDate !== null &&
        !needsPhone &&
        (fulfilment === 'pickup' || deliveryAddress.trim() !== '') &&
        orderItems.every((it) => sumSizes(it.sizes) > 0);

    // ── Handlers ────────────────────────────────────────────────────────────
    const handleFile = (f?: File) => {
        if (!f) {
            return;
        }

        if (f.size > MAX_UPLOAD_BYTES) {
            setFileError(
                `${f.name} is larger than 300MB. Export a smaller file or send the shop a link in the notes.`,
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
                    setRasterUrl(preview.url);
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
                    setRasterUrl(null);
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
        setRasterUrl(null);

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

    const handleRemoveItem = (uid: string) => {
        setOrderItems((prev) => prev.filter((it) => it.uid !== uid));
    };

    const handleAddProduct = (p: Product) => {
        setOrderItems((prev) => [
            ...prev,
            { uid: newUid(), product: p, sizes: emptyQtys(sizeCodes(p.sizes)) },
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
        setRasterUrl(null);
    };

    // The designer is another page. Keep the form, and any uploaded file, so Back or Save returns to it intact.
    const stashForDesigner = async () => {
        const upload = vectorFile ?? designFile;

        writeDraft(scope, {
            savedAt: Date.now(),
            orderName,
            notes,
            dueDate,
            trimColor,
            items: orderItems.map((item) => ({
                productId: item.product.id,
                sizes: item.sizes,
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

    const goToCatalog = () => {
        router.visit('/catalog');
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
        campaignName: firstProduct?.name ?? 'Order Design',
        modelPath,
        rasterUrl,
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
                <h1 className="text-xl font-bold text-foreground">New Order</h1>
                <p className="text-sm text-muted-foreground">
                    No products are available to order yet.
                </p>
                <button
                    onClick={goToCatalog}
                    className="rounded-lg border border-border px-4 py-2 text-sm"
                >
                    Back to catalog
                </button>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            {showPicker && (
                <ProductPickerModal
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
                    onClick={goToCatalog}
                    aria-label="Back to catalog"
                    className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted"
                >
                    <ChevronLeft size={18} />
                </button>
                <div>
                    <h1 className="text-xl font-bold text-foreground">
                        {orderToEdit ? 'Edit Order' : 'Bulk Order'}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Mix different apparel types in a single order — each
                        with its own size breakdown.
                    </p>
                </div>
            </div>

            {notice && (
                <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-800"
                >
                    <Info
                        size={15}
                        className="mt-0.5 flex-shrink-0 text-indigo-500"
                    />
                    <p className="flex-1">{notice}</p>
                    <button
                        type="button"
                        onClick={() => setNotice(null)}
                        aria-label="Dismiss"
                        className="rounded p-0.5 text-indigo-500 hover:bg-indigo-100"
                    >
                        <X size={14} />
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
                            placeholder="Friday team jerseys"
                            className="w-full rounded-lg border border-border bg-muted px-3 py-2.5 text-sm focus:border-indigo-300 focus:outline-none"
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
                            onRemove={handleRemoveItem}
                        />
                    ))}

                    {/* Add Another Product */}
                    <button
                        onClick={() => setShowPicker(true)}
                        className="group flex w-full items-center justify-center gap-2.5 rounded-xl border-2 border-dashed border-indigo-300 py-3.5 text-sm font-semibold text-indigo-600 transition-all hover:border-indigo-400 hover:bg-indigo-50"
                    >
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 transition-colors group-hover:bg-indigo-200">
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
                                    When do you need your order ready for
                                    collection?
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
                            <CalendarPicker
                                value={dueDate}
                                onChange={setDueDate}
                                label=""
                                todayIso={shop.today}
                                minDaysFromNow={shop.minLeadDays}
                                maxDaysFromNow={shop.maxLeadDays}
                            />
                        </div>
                        {!dueDate && (
                            <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-600">
                                <AlertTriangle size={12} /> A due date is
                                required to proceed.
                            </p>
                        )}
                    </Card>

                    {needsPhone && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                            The shop needs a phone number to reach you about
                            your order.{' '}
                            <a
                                href="/settings/profile"
                                className="font-semibold underline"
                            >
                                Add it to your profile
                            </a>
                            , then come back.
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
                                    className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm ${fulfilment === value ? 'border-indigo-400 bg-indigo-50' : 'border-border'}`}
                                >
                                    <input
                                        type="radio"
                                        name="fulfilment"
                                        checked={fulfilment === value}
                                        onChange={() => setFulfilment(value)}
                                        className="accent-indigo-600"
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
                                    placeholder="Delivery address"
                                    className="mt-3 w-full resize-none rounded-lg border border-border bg-muted px-3 py-2.5 text-sm focus:outline-none"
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
                            <div className="flex flex-col gap-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 sm:flex-row sm:items-center">
                                <div className="h-24 w-[72px] flex-shrink-0 overflow-hidden rounded-lg border border-border bg-white">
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
                                <div
                                    role="button"
                                    tabIndex={0}
                                    aria-label="Upload a design file"
                                    onKeyDown={(e) => {
                                        if (
                                            e.key === 'Enter' ||
                                            e.key === ' '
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
                                    onClick={() => fileRef.current?.click()}
                                    className={`cursor-pointer rounded-xl border-2 border-dashed p-7 text-center transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${dragging ? 'scale-[1.01] border-primary bg-accent' : 'border-border hover:border-indigo-300 hover:bg-muted/30'}`}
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
                                        accept="image/*,.pdf,.ai,.eps,.svg"
                                    />
                                    {fileName ? (
                                        <div>
                                            <div className="flex items-center justify-center gap-3">
                                                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-100">
                                                    <FileText
                                                        size={16}
                                                        className="text-indigo-600"
                                                    />
                                                </div>
                                                <div className="text-left">
                                                    <p className="text-sm font-semibold break-all text-foreground">
                                                        {baseName(fileName)}
                                                    </p>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            removeUpload();
                                                        }}
                                                        className="mt-0.5 text-xs text-red-500 hover:underline"
                                                    >
                                                        Remove
                                                    </button>
                                                </div>
                                            </div>
                                            {fileProgress && (
                                                <div
                                                    className="mx-auto mt-3 max-w-sm"
                                                    onClick={(e) =>
                                                        e.stopPropagation()
                                                    }
                                                >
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
                                                Drop your design file here
                                            </p>
                                            <p className="mt-1 text-xs text-muted-foreground">
                                                or{' '}
                                                <span className="font-medium text-indigo-600">
                                                    click to browse
                                                </span>{' '}
                                                · PNG, JPG, AI, PDF, EPS, SVG up
                                                to 300MB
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
                                        {fileName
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
                            Preview the shirt color and where your artwork sits.
                            Collar, placket, and buttons use the trim color.
                        </p>
                        <div className="mb-3 flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">
                                Collar and placket
                            </span>
                            <button
                                type="button"
                                aria-pressed={trimColor === '#ffffff'}
                                onClick={() => setTrimColor('#ffffff')}
                                className={`rounded-md border px-3 py-1.5 text-sm ${trimColor === '#ffffff' ? 'border-indigo-600 bg-white text-foreground' : 'border-border bg-muted text-foreground'}`}
                            >
                                White
                            </button>
                            <button
                                type="button"
                                aria-pressed={trimColor === '#000000'}
                                onClick={() => setTrimColor('#000000')}
                                className={`rounded-md border px-3 py-1.5 text-sm ${trimColor === '#000000' ? 'border-indigo-600 bg-black text-white' : 'border-border bg-neutral-800 text-white'}`}
                            >
                                Black
                            </button>
                        </div>
                        <ShirtViewer
                            color={color}
                            trimColor={trimColor}
                            designUrl={designUrl}
                            modelPath={modelPath}
                            layout={shirtLayout}
                            mapSleeves={mapSleeves}
                            collarUrl={collarUrl}
                        />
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
                            placeholder="e.g. Print on left chest only, Pantone 286 C for the logo, 100% cotton preferred..."
                            rows={4}
                            className="w-full resize-none rounded-lg border border-border bg-muted px-3 py-2.5 text-sm transition-all placeholder:text-muted-foreground focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                        />
                    </Card>
                </div>

                {/* ── Right: Order Summary ── */}
                <div className="space-y-4">
                    <Card className="sticky top-4 p-4">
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
                                                    className="text-indigo-500"
                                                />
                                                <span className="truncate text-xs font-bold text-foreground">
                                                    {item.product.name}
                                                </span>
                                                <span className="ml-auto text-xs font-bold text-indigo-600 tabular-nums">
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
                                                            <span className="flex h-6 w-6 items-center justify-center rounded bg-indigo-600 text-[10px] font-bold text-white">
                                                                {s}
                                                            </span>
                                                            <span className="font-medium text-foreground">
                                                                {item.sizes[s]}{' '}
                                                                pcs
                                                            </span>
                                                        </div>
                                                        <span className="text-[10px] text-muted-foreground/60">
                                                            {formatRM(
                                                                unitPriceFor(
                                                                    item.product
                                                                        .basePrice,
                                                                    item.product
                                                                        .sizes,
                                                                    s,
                                                                ),
                                                            )}{' '}
                                                            each
                                                        </span>
                                                        <span className="font-bold text-indigo-600 tabular-nums">
                                                            {formatRM(
                                                                item.sizes[s] *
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
                                    className="mb-1.5 text-muted-foreground/40"
                                />
                                <p className="text-xs font-medium text-muted-foreground">
                                    No sizes selected yet
                                </p>
                                <p className="mt-0.5 text-xs text-muted-foreground/70">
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
                                    className={`font-bold tabular-nums ${totalQty > 0 ? 'text-indigo-600' : 'text-muted-foreground'}`}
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
                                    Estimated subtotal
                                </span>
                                <span className="text-base font-bold text-foreground tabular-nums">
                                    {formatRM(subtotal)}
                                </span>
                            </div>
                        </div>

                        {totalQty > 0 && (
                            <div className="mt-3 overflow-hidden rounded-xl border border-indigo-200">
                                <div className="bg-indigo-600 px-4 py-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-indigo-100">
                                            Estimated deposit
                                        </span>
                                        <span className="text-lg font-black text-white tabular-nums">
                                            {formatRM(deposit)}
                                        </span>
                                    </div>
                                    <p className="mt-0.5 text-xs text-indigo-300">
                                        about {depositPercent}% of the estimate
                                        · paid after acceptance
                                    </p>
                                </div>
                                <div className="flex items-center justify-between bg-indigo-50 px-4 py-2.5">
                                    <span className="text-xs font-medium text-indigo-600">
                                        Balance on collection
                                    </span>
                                    <span className="text-sm font-bold text-indigo-700 tabular-nums">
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
                                    className="flex-shrink-0 text-indigo-500"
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
                                    const u = urgencyMeta(dueDate);

                                    return u ? (
                                        <span
                                            className={`flex-shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold ${u.color} ${u.bg} ${u.border}`}
                                        >
                                            {u.label}
                                        </span>
                                    ) : null;
                                })()}
                            </div>
                        ) : (
                            <div className="mt-3 flex items-center gap-2 rounded-lg border border-dashed border-amber-300 bg-amber-50 px-3.5 py-3">
                                <Calendar
                                    size={14}
                                    className="flex-shrink-0 text-amber-500"
                                />
                                <p className="text-xs font-medium text-amber-700">
                                    No due date selected
                                </p>
                            </div>
                        )}

                        {submitErrors.length > 0 && (
                            <div
                                role="alert"
                                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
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
                            className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            {processing
                                ? submitPercent !== null
                                    ? `Submitting ${submitPercent}%`
                                    : 'Submitting...'
                                : orderToEdit
                                  ? 'Resubmit Order Request'
                                  : 'Submit Order Request'}{' '}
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
                                {totalQty === 0
                                    ? 'Add quantities to continue'
                                    : !dueDate
                                      ? 'Select a due date to continue'
                                      : 'All products need at least one size'}
                            </p>
                        ) : (
                            fileProgress !== null && (
                                <p className="mt-1.5 text-center text-xs text-muted-foreground">
                                    Preparing your file. You can send the order
                                    in a moment.
                                </p>
                            )
                        )}
                        <button
                            type="button"
                            onClick={goToCatalog}
                            className="mt-2 w-full py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                        >
                            Back to Catalog
                        </button>
                    </Card>

                    <Card className="p-4">
                        <div className="flex items-start gap-3">
                            <Info
                                size={16}
                                className="mt-0.5 flex-shrink-0 text-indigo-500"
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
