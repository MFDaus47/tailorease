import { router } from '@inertiajs/react';
import {
    ChevronLeft, RefreshCw, Layers, AlertTriangle, FileText, Upload,
    Calendar, ArrowRight, Info, ChevronDown, ChevronRight, Plus, Trash2, X, Package,
} from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { DEFAULT_MODEL_PATH } from '@/components/apparel/ShirtModel';
import type { PrintLayout } from '@/components/apparel/ShirtModel';
import ShirtViewer from '@/components/apparel/ShirtViewer';
import OpenDesignerButton from '@/components/designer/OpenDesignerButton';
import { composeDesignerPreview } from '@/lib/designer-atlas';
import { loadGarmentTemplate } from '@/lib/garment-template';
import { clearDraft, deleteFiles, draftScope, readDraft, saveFiles, takeFiles, writeDraft } from '@/lib/order-draft';
import { composeSheetPreview } from '@/lib/print-sheet';
import { emptyDesign } from '@/lib/production-doc';
import { exportProductionFiles } from '@/lib/production-export';
import { measurePlacedSheet } from '@/lib/sheet-paint';
import { isVectorFile, rasterizeForPreview } from '@/lib/vector-preview';
import type { DesignElement } from '@/types/designer';

function UploadMeter({ label, percent }: { label: string; percent: number | null }) {
    return (
        <div className="w-full text-left">
            <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                <span>{label}</span>
                {percent !== null && <span>{percent}%</span>}
            </div>
            <div className="h-1 overflow-hidden rounded-sm bg-muted">
                <div className="h-full bg-primary" style={{ width: percent === null ? '100%' : `${percent}%` }} />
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
    depositRate: number;
    image: string;
    modelPath?: string | null;
    description: string;
    available: boolean;
    rating: number;
    orders: number;
};

type BulkSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';
const BULK_SIZES: BulkSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

type OrderItem = {
    uid: string; // client-side unique id
    product: Product;
    sizes: Record<BulkSize, number>;
};

// ─── Sub-components ───────────────────────────────────────────────────────────

const MAX_PER_SIZE = 9999;

function SizeStepper({ value, onChange, active, label }: { value: number; onChange: (v: number) => void; active: boolean; label: string }) {
    return (
        <div className="flex items-center gap-1.5">
            <button
                type="button"
                onClick={() => onChange(Math.max(0, value - 1))}
                disabled={value === 0}
                aria-label={`One fewer ${label}`}
                className={`w-7 h-7 rounded-md border flex items-center justify-center text-sm font-semibold transition-all select-none ${
                    value === 0
                        ? 'border-border text-muted-foreground/40 cursor-not-allowed'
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
                onFocus={e => e.currentTarget.select()}
                onChange={e => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                    onChange(Math.min(MAX_PER_SIZE, digits === '' ? 0 : parseInt(digits, 10)));
                }}
                className={`w-12 h-7 text-center text-sm font-bold tabular-nums rounded-md border border-transparent bg-transparent hover:border-border focus:border-indigo-400 focus:bg-card focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-colors ${active ? 'text-indigo-600' : 'text-foreground'}`}
            />
            <button
                type="button"
                onClick={() => onChange(Math.min(MAX_PER_SIZE, value + 1))}
                aria-label={`One more ${label}`}
                className="w-7 h-7 rounded-md border border-border flex items-center justify-center text-sm font-semibold text-foreground hover:bg-muted active:scale-95 transition-all select-none"
            >
                +
            </button>
        </div>
    );
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
    return <div className={`bg-card rounded-xl border border-border shadow-sm ${className}`}>{children}</div>;
}

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const WEEKDAYS = ['Su','Mo','Tu','We','Th','Fr','Sa'];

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
    return fromIsoDate(value).toLocaleDateString('en-US', long
        ? { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' }
        : { month: 'short', day: 'numeric', year: 'numeric' });
}

function urgencyMeta(dateStr: string | null): { label: string; color: string; bg: string; border: string } | null {
    if (!dateStr) {
return null;
}

    const today = new Date(); today.setHours(0,0,0,0);
    const due = fromIsoDate(dateStr);
    const days = Math.round((due.getTime() - today.getTime()) / 86400000);

    if (days < 0)  {
return { label: 'Overdue',        color: 'text-red-700',    bg: 'bg-red-50',    border: 'border-red-300' };
}

    if (days <= 7) {
return { label: `${days}d left`,   color: 'text-red-600',    bg: 'bg-red-50',    border: 'border-red-200' };
}

    if (days <= 14) {
return { label: `${days}d left`,  color: 'text-amber-700',  bg: 'bg-amber-50',  border: 'border-amber-200' };
}

    return                 { label: `${days}d left`,  color: 'text-emerald-700',bg: 'bg-emerald-50',border: 'border-emerald-200' };
}

function CalendarPicker({ value, onChange, label = 'Expected Due Date', minDaysFromNow = 3 }: {
    value: string | null;
    onChange: (iso: string) => void;
    label?: string;
    minDaysFromNow?: number;
}) {
    const [open, setOpen] = useState(false);
    const today = new Date(); today.setHours(0,0,0,0);
    const minDate = new Date(today); minDate.setDate(today.getDate() + minDaysFromNow);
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
                popoverRef.current && !popoverRef.current.contains(e.target as Node) &&
                triggerRef.current && !triggerRef.current.contains(e.target as Node)
            ) {
setOpen(false);
}
        };
        document.addEventListener('mousedown', handler);

        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const prevMonth = () => {
 if (viewMonth === 0) {
 setViewMonth(11); setViewYear(y => y - 1); 
} else {
setViewMonth(m => m - 1);
} 
};
    const nextMonth = () => {
 if (viewMonth === 11) {
 setViewMonth(0); setViewYear(y => y + 1); 
} else {
setViewMonth(m => m + 1);
} 
};

    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [...Array(firstDay).fill(null), ...Array.from({length: daysInMonth}, (_, i) => i + 1)];

    while (cells.length % 7 !== 0) {
cells.push(null);
}

    const selectedDate = value ? fromIsoDate(value) : null;
    const isSelected = (d: number) => selectedDate?.getFullYear() === viewYear && selectedDate?.getMonth() === viewMonth && selectedDate?.getDate() === d;
    const isDisabled = (d: number) => new Date(viewYear, viewMonth, d) < minDate;
    const isToday = (d: number) => {
 const t = new Date();

 return t.getFullYear() === viewYear && t.getMonth() === viewMonth && t.getDate() === d; 
};
    const select = (d: number) => {
 onChange(toIsoDate(new Date(viewYear, viewMonth, d))); setOpen(false);
};
    const displayValue = value ? formatDueDate(value) : null;
    const urgency = urgencyMeta(value);

    return (
        <div>
            <label className="text-xs font-semibold text-foreground block mb-1.5">{label}</label>
            <button
                ref={triggerRef}
                type="button"
                onClick={() => open ? setOpen(false) : openPicker()}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-sm transition-all ${open ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-border hover:border-indigo-300'} bg-card`}
            >
                <span className={`flex items-center gap-2.5 ${displayValue ? 'text-foreground' : 'text-muted-foreground'}`}>
                    <Calendar size={15} className={displayValue ? 'text-indigo-500' : 'text-muted-foreground'} />
                    {displayValue || 'Select a date...'}
                </span>
                {urgency && <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${urgency.color} ${urgency.bg} ${urgency.border}`}>{urgency.label}</span>}
                {!urgency && <ChevronDown size={14} className="text-muted-foreground" />}
            </button>
            {open && (
                <div ref={popoverRef} style={style} className="bg-card rounded-xl border border-border shadow-2xl overflow-hidden select-none">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
                        <button onClick={prevMonth} className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"><ChevronLeft size={15} /></button>
                        <span className="text-sm font-bold text-foreground">{MONTHS[viewMonth]} {viewYear}</span>
                        <button onClick={nextMonth} className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"><ChevronRight size={15} /></button>
                    </div>
                    <div className="grid grid-cols-7 px-3 pt-2 pb-1">
                        {WEEKDAYS.map(d => <div key={d} className="text-center text-xs font-semibold text-muted-foreground py-1">{d}</div>)}
                    </div>
                    <div className="grid grid-cols-7 px-3 pb-3 gap-y-0.5">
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
                                        selected ? 'bg-indigo-600 text-white font-bold shadow-sm'
                                        : disabled ? 'text-muted-foreground/30 cursor-not-allowed'
                                        : tod ? 'border border-indigo-300 text-indigo-600 font-bold hover:bg-indigo-50'
                                        : 'text-foreground hover:bg-muted'
                                    }`}
                                >{d}</button>
                            );
                        })}
                    </div>
                    <div className="px-4 py-2.5 border-t border-border bg-muted/20">
                        <p className="text-xs text-muted-foreground">Earliest available: <span className="font-semibold text-foreground">{minDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span></p>
                    </div>
                </div>
            )}
        </div>
    );
}

// ─── Product Picker Modal ─────────────────────────────────────────────────────

function ProductPickerModal({ products, current, onSelect, onClose }: {
    products: Product[];
    current: string[];
    onSelect: (p: Product) => void;
    onClose: () => void;
}) {
    const [search, setSearch] = useState('');
    const available = products.filter(
        p => p.available && (search === '' || p.name.toLowerCase().includes(search.toLowerCase()))
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
            <div className="relative bg-card rounded-2xl border border-border shadow-2xl w-full max-w-lg max-h-[80vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                    <div>
                        <h2 className="text-sm font-bold text-foreground">Add a Product</h2>
                        <p className="text-xs text-muted-foreground mt-0.5">Select an apparel type to add to this order.</p>
                    </div>
                    <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition-colors"><X size={16} /></button>
                </div>
                {/* Search */}
                <div className="px-5 py-3 border-b border-border">
                    <input
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        placeholder="Search products..."
                        className="w-full px-3 py-2 text-sm bg-muted rounded-lg border border-border focus:border-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-all"
                        autoFocus
                    />
                </div>
                {/* Product list */}
                <div className="overflow-y-auto flex-1 p-3 space-y-2">
                    {available.length === 0 && (
                        <div className="py-10 text-center text-sm text-muted-foreground">No products found.</div>
                    )}
                    {available.map(p => {
                        const alreadyAdded = current.includes(p.id);

                        return (
                            <button
                                key={p.id}
                                onClick={() => {
 if (!alreadyAdded) {
 onSelect(p); onClose(); 
} 
}}
                                disabled={alreadyAdded}
                                className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                                    alreadyAdded
                                        ? 'border-indigo-200 bg-indigo-50/50 opacity-60 cursor-not-allowed'
                                        : 'border-border hover:border-indigo-300 hover:bg-muted/30 active:scale-[0.99]'
                                }`}
                            >
                                <img src={p.image} alt={p.name} className="w-12 h-12 rounded-lg object-cover bg-slate-100 flex-shrink-0" />
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold text-foreground truncate">{p.name}</p>
                                    <p className="text-xs text-muted-foreground">{p.category} · RM{p.basePrice}/pc</p>
                                </div>
                                {alreadyAdded
                                    ? <span className="text-xs font-medium text-indigo-600 bg-indigo-100 px-2 py-0.5 rounded-full flex-shrink-0">Added</span>
                                    : <span className="text-xs text-muted-foreground flex-shrink-0">+ Add</span>
                                }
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
    item, index, isOnly, onSizeChange, onRemove,
}: {
    item: OrderItem;
    index: number;
    isOnly: boolean;
    onSizeChange: (uid: string, size: BulkSize, val: number) => void;
    onRemove: (uid: string) => void;
}) {
    const { product, sizes } = item;
    const totalQty = Object.values(sizes).reduce((a, b) => a + b, 0);
    const activeLines = BULK_SIZES.filter(s => sizes[s] > 0);

    return (
        <Card className="overflow-hidden">
            {/* Product header */}
            <div className={`flex items-center gap-3 px-5 py-3.5 border-b border-border ${index === 0 ? 'bg-indigo-50/40' : 'bg-muted/20'}`}>
                <img src={product.image} alt={product.name} className="w-10 h-10 rounded-lg object-cover bg-slate-100 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-foreground truncate">{product.name}</p>
                    <p className="text-xs text-muted-foreground">{product.category} · <span className="font-semibold text-foreground">RM{product.basePrice}</span>/pc</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                    {totalQty > 0 && (
                        <button
                            onClick={() => BULK_SIZES.forEach(s => onSizeChange(item.uid, s, 0))}
                            className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-muted transition-colors"
                        >
                            <RefreshCw size={10} /> Clear
                        </button>
                    )}
                    {!isOnly && (
                        <button
                            onClick={() => onRemove(item.uid)}
                            className="p-1.5 rounded-lg hover:bg-red-50 text-muted-foreground hover:text-red-600 transition-colors"
                            title="Remove this product"
                        >
                            <Trash2 size={14} />
                        </button>
                    )}
                </div>
            </div>

            {/* Size rows */}
            <div className="divide-y divide-border">
                {BULK_SIZES.map(size => {
                    const qty = sizes[size];
                    const active = qty > 0;
                    const lineTotal = qty * product.basePrice;

                    return (
                        <div key={size} className={`flex items-center px-5 py-3 transition-colors ${active ? 'bg-indigo-50/60' : 'hover:bg-muted/20'}`}>
                            <div className="w-16 flex items-center">
                                <div className={`w-9 h-9 rounded-lg flex items-center justify-center text-sm font-bold border-2 transition-all ${active ? 'border-indigo-400 bg-indigo-500 text-white shadow-sm shadow-indigo-100' : 'border-border bg-background text-muted-foreground'}`}>
                                    {size}
                                </div>
                            </div>
                            <div className="flex-1 min-w-0 px-4 hidden sm:block">
                                <p className={`text-xs font-medium transition-colors ${active ? 'text-indigo-700' : 'text-muted-foreground'}`}>
                                    {{ XS: 'Extra Small — fits 28–30" chest', S: 'Small — fits 34–36" chest', M: 'Medium — fits 38–40" chest', L: 'Large — fits 42–44" chest', XL: 'Extra Large — fits 46–48" chest', XXL: 'Double XL — fits 50–52" chest' }[size]}
                                </p>
                                {active && <p className="text-xs text-indigo-500 font-medium mt-0.5">RM{product.basePrice} × {qty} = RM{lineTotal}</p>}
                            </div>
                            <div className="flex items-center gap-3">
                                <SizeStepper value={qty} onChange={v => onSizeChange(item.uid, size, v)} active={active} label={`${product.name} size ${size}`} />
                                {active ? <span className="text-xs font-semibold text-indigo-600 w-14 text-right tabular-nums">RM{lineTotal}</span> : <span className="w-14" />}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Item footer total */}
            <div className={`flex items-center justify-between px-5 py-3 border-t-2 transition-colors ${totalQty > 0 ? 'border-indigo-200 bg-indigo-50' : 'border-border bg-muted/20'}`}>
                <div className={`flex items-center gap-2 text-sm font-bold ${totalQty > 0 ? 'text-indigo-700' : 'text-muted-foreground'}`}>
                    <Layers size={14} /> {totalQty > 0 ? `${totalQty} pcs` : 'No sizes selected'}
                </div>
                {totalQty > 0 && (
                    <div className="flex items-center gap-1.5">
                        {activeLines.map(s => (
                            <span key={s} className="inline-flex items-center gap-1 text-xs font-semibold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                                {s}: {sizes[s]}
                            </span>
                        ))}
                        <span className="text-sm font-bold text-indigo-700 ml-2 tabular-nums">RM{(totalQty * product.basePrice).toLocaleString()}</span>
                    </div>
                )}
            </div>

            {totalQty === 0 && (
                <div className="px-5 py-3 flex items-center gap-2.5 bg-amber-50 border-t border-amber-100">
                    <AlertTriangle size={13} className="text-amber-500 flex-shrink-0" />
                    <p className="text-xs text-amber-700">Add at least one size for this product, or remove it from the order.</p>
                </div>
            )}
        </Card>
    );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const emptyQtys = (): Record<BulkSize, number> => ({ XS: 0, S: 0, M: 0, L: 0, XL: 0, XXL: 0 });
let uidCounter = 0;
const newUid = () => `item-${++uidCounter}`;

function objectUrl(blob: Blob): string {
    return URL.createObjectURL(blob);
}

function loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('The picture could not be read.'));
        image.src = url;
    });
}

async function shopLayout(url: string, modelPath: string | null, name: string | null) {
    const template = await loadGarmentTemplate(modelPath || DEFAULT_MODEL_PATH);
    const image = await loadImage(url);
    const boxes = measurePlacedSheet(image, true);
    const doc = emptyDesign(template.modelPath, name);

    return exportProductionFiles(image, boxes, doc, template);
}

// Orders are posted as multipart form data, so saved sizes can come back as strings ("50").
// Added up as strings they join ("0" + "50" = "050"), which made every edited order fail validation.
function cleanSizes(saved: unknown): Record<BulkSize, number> {
    const source = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
    const sizes = emptyQtys();

    for (const size of BULK_SIZES) {
        const value = Math.floor(Number(source[size]));
        sizes[size] = Number.isFinite(value) && value > 0 ? Math.min(MAX_PER_SIZE, value) : 0;
    }

    return sizes;
}

function buildInitialItems(product: Product, orderToEdit: any, products: Product[]): OrderItem[] {
    if (orderToEdit?.items && Array.isArray(orderToEdit.items) && orderToEdit.items.length > 0) {
        return orderToEdit.items.map((it: any) => {
            const prod = products.find((p) => p.id === it.product_id) ?? {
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

            return { uid: newUid(), product: prod, sizes: cleanSizes(it.sizes) };
        });
    }

    // Legacy single-product or fresh start
    return [{ uid: newUid(), product, sizes: cleanSizes(orderToEdit?.sizes) }];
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

function itemsFromDraft(draftItems: { productId: string; sizes: Record<string, number> }[], products: Product[]): OrderItem[] {
    return draftItems.flatMap((entry) => {
        const found = products.find((candidate) => candidate.id === entry.productId);

        return found ? [{ uid: newUid(), product: found, sizes: cleanSizes(entry.sizes) }] : [];
    });
}

export default function OrderForm({ product, orderToEdit, products = [], design = null, productId = null }: {
    product?: Product | null;
    orderToEdit?: any;
    products?: Product[];
    design?: StudioDesign | null;
    productId?: string | null;
}) {
    const scope = draftScope(orderToEdit?.id ? String(orderToEdit.id) : null);
    // Written just before the designer visit, so it is only here when the customer came back from it.
    const [draft] = useState(() => (typeof window === 'undefined' ? null : readDraft(scope)));
    const [color] = useState('#ffffff');
    const [trimColor, setTrimColor] = useState(draft?.trimColor === '#000000' ? '#000000' : '#ffffff');
    const [designFile, setDesignFile] = useState<File | null>(null);
    // A design saved in the studio. It is one of two artwork sources; an uploaded file replaces it and the other way round.
    const [studio, setStudio] = useState<StudioDesign | null>(design);
    const studioSheet = studio?.previewLayout === 'sheet';
    const [designUrl, setDesignUrl] = useState<string | null>(
        design?.preview || orderToEdit?.design_vector_raster_path || orderToEdit?.design_file_path || null,
    );
    const [fileName, setFileName] = useState<string | null>(
        design ? null : (orderToEdit?.design_vector_path || orderToEdit?.design_file_path || null),
    );
    const [vectorFile, setVectorFile] = useState<File | null>(null);
    const [vectorRemoved, setVectorRemoved] = useState(false);
    const [designRemoved, setDesignRemoved] = useState(false);
    const [rasterUrl, setRasterUrl] = useState<string | null>(design ? null : (orderToEdit?.design_vector_raster_path ?? null));
    const [shirtLayout, setShirtLayout] = useState<PrintLayout>(studioSheet ? 'sheet' : 'full');
    const [mapSleeves, setMapSleeves] = useState(studioSheet);
    const [collarUrl, setCollarUrl] = useState<string | null>(null);
    const [fileError, setFileError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [submitErrors, setSubmitErrors] = useState<string[]>([]);
    const [fileProgress, setFileProgress] = useState<{ label: string; percent: number | null } | null>(null);
    const [submitPercent, setSubmitPercent] = useState<number | null>(null);
    const previewToken = useRef(0);
    const fileJob = useRef(0);
    const uploadAbort = useRef<AbortController | null>(null);
    const draftRestored = useRef(false);

    const showOnShirt = (url: string, pages: string[] = [], onPlace?: (done: number, total: number) => void) => {
        const token = previewToken.current + 1;
        previewToken.current = token;
        setDesignUrl(url);
        setShirtLayout('full');
        setMapSleeves(false);
        setCollarUrl(null);

        return composeSheetPreview(pages.length > 1 ? pages : url, onPlace).then((atlas) => {
            if (token !== previewToken.current || !atlas) {
                return;
            }

            setDesignUrl(atlas);
            setShirtLayout('sheet');
            setMapSleeves(true);
        }).catch(() => undefined);
    };
    const [orderName, setOrderName] = useState(draft?.orderName ?? orderToEdit?.order_name ?? '');
    const [notes, setNotes] = useState(draft?.notes ?? orderToEdit?.notes ?? '');
    const [dueDate, setDueDate] = useState<string | null>(
        draft ? draft.dueDate : (orderToEdit?.due_date ? String(orderToEdit.due_date).slice(0, 10) : null),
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

        return kept.length > 0 ? kept : buildInitialItems(initialProduct, orderToEdit, products);
    });
    const modelPath = orderItems[0]?.product?.modelPath || null;

    // Paint a studio design from its elements so the collar panel and the sleeves are on the shirt too.
    useEffect(() => {
        if (!studio || studio.previewLayout !== 'sheet' || !Array.isArray(studio.elements)) {
            return;
        }

        const token = previewToken.current + 1;
        previewToken.current = token;

        void loadGarmentTemplate(modelPath || DEFAULT_MODEL_PATH)
            .then((template) => composeDesignerPreview(template, studio.elements as DesignElement[], studio.shirtColor || '#ffffff'))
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
    const allItemTotals = orderItems.map(item => {
        const qty = Object.values(item.sizes).reduce((a, b) => a + b, 0);

        return { uid: item.uid, qty, subtotal: qty * item.product.basePrice };
    });
    const totalQty = allItemTotals.reduce((a, b) => a + b.qty, 0);
    const subtotal  = allItemTotals.reduce((a, b) => a + b.subtotal, 0);
    // Use first item's deposit rate as the order deposit rate (all products currently share 50%)
    const depositRate = orderItems[0]?.product.depositRate ?? 0.5;
    const deposit = Math.round(subtotal * depositRate);
    const remaining = Math.max(0, Math.round(subtotal - deposit));
    const canCheckout = totalQty > 0 && dueDate !== null && orderItems.every(it => Object.values(it.sizes).reduce((a,b) => a+b, 0) > 0);

    // ── Handlers ────────────────────────────────────────────────────────────
    const handleFile = (f?: File) => {
        if (!f) {
            return;
        }

        if (f.size > MAX_UPLOAD_BYTES) {
            setFileError(`${f.name} is larger than 300MB. Export a smaller file or send the shop a link in the notes.`);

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
            void rasterizeForPreview(f, (progress) => {
                if (!stillCurrent()) {
                    return;
                }

                setFileProgress({ label: progress.label, percent: progress.percent });
            }, controller.signal)
                .then(async (preview) => {
                    if (!stillCurrent()) {
                        return;
                    }

                    const rasterFile = new File([preview.blob], `${f.name}.png`, { type: 'image/png' });
                    setDesignFile(rasterFile);
                    setRasterUrl(preview.url);
                    await showOnShirt(objectUrl(preview.blob), preview.pageUrls, (done, total) => {
                        if (!stillCurrent()) {
                            return;
                        }

                        setFileProgress({
                            label: 'Placing the pieces',
                            percent: 80 + Math.round((done / Math.max(1, total)) * 20),
                        });
                    });
                })
                .catch((error: unknown) => {
                    if (!stillCurrent() || (error instanceof DOMException && error.name === 'AbortError')) {
                        return;
                    }

                    setDesignFile(f);
                    setDesignUrl(null);
                    setShirtLayout('full');
                    setMapSleeves(false);
                    setRasterUrl(null);
                    const message = error instanceof Error ? error.message : "";
                    setFileError(message || "A preview of this file could not be drawn. The original is still saved for the shop.");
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
                    setFileProgress({ label: 'Preparing the preview', percent: null });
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
        setOrderItems(prev => prev.map(it => it.uid === uid ? { ...it, sizes: { ...it.sizes, [size]: val } } : it));
    };

    const handleRemoveItem = (uid: string) => {
        setOrderItems(prev => prev.filter(it => it.uid !== uid));
    };

    const handleAddProduct = (p: Product) => {
        setOrderItems(prev => [...prev, { uid: newUid(), product: p, sizes: emptyQtys() }]);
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
            items: orderItems.map(item => ({ productId: item.product.id, sizes: item.sizes })),
            hadFile: upload !== null,
        });

        if (upload) {
            await saveFiles(scope, { design: vectorFile ? null : designFile, vector: vectorFile });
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
        const replaced = design !== null && String(orderToEdit?.design_id ?? '') !== design.id;

        void (async () => {
            const files = draft.hadFile && !replaced ? await takeFiles(scope) : null;
            clearDraft(scope);
            const upload = files?.vector ?? files?.design ?? null;

            if (upload) {
                handleFile(upload);
                setNotice('Welcome back. Your order details and uploaded file were kept.');
            } else if (draft.hadFile && !replaced) {
                setFileError('Your uploaded file could not be kept while you were in the designer. Please attach it again.');
                setNotice('Welcome back. Your order details were kept.');
            } else {
                setNotice(replaced ? 'Design added. Your order details were kept.' : 'Welcome back. Your order details were kept.');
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

        const items = orderItems.map(it => {
            const qty = Object.values(it.sizes).reduce((a, b) => a + b, 0);

            return {
                product_id:     it.product.id,
                product_name:   it.product.name,
                sizes:          it.sizes,
                total_quantity: qty,
                base_price:     it.product.basePrice,
                subtotal:       qty * it.product.basePrice,
            };
        });

        const firstItem = items[0];
        const payload: Record<string, any> = {
            product_id:        firstItem.product_id,
            product_name:      items.length === 1 ? firstItem.product_name : `${items.length} Products`,
            order_name:        orderName.trim() || null,
            sizes:             firstItem.sizes,
            total_quantity:    totalQty,
            total:             subtotal,
            deposit:           deposit,
            remaining_balance: remaining,
            due_date:          dueDate,
            notes:             notes || null,
            has_design:        !!(studio || designFile || fileName),
            // Only a design that is still attached is sent. Dropping or replacing it must also drop the id,
            // or the server keeps showing the old design.
            design_id:         studio?.id ?? null,
            items,
            sheet_removed:     false,
            clear_sheet:       false,
        };

        if (designRemoved) {
            payload.sheet_removed = true;
        } else if (studio) {
            // The shop files come from the design itself (its millimetre layout), never from the preview picture.
            // A different design than the order already had also clears the older upload's pieces.
            if (orderToEdit && String(orderToEdit.design_id ?? '') !== studio.id) {
                payload.sheet_removed = true;
            }
        } else if (vectorFile) {
            if (designFile) {
                payload.design_file = designFile;
            }

            payload.design_vector = vectorFile;
            payload.clear_sheet = true;
            payload.has_design = true;
        } else if (designUrl) {
            try {
                const printed = await shopLayout(designUrl, modelPath, fileName);

                if (designFile) {
                    payload.design_file = designFile;
                }

                payload.design_print = new File([printed.svg], 'print-layout.svg', { type: 'image/svg+xml' });
                payload.design_front = new File([printed.front], 'front-piece.png', { type: 'image/png' });
                payload.design_back = new File([printed.back], 'back-piece.png', { type: 'image/png' });
                payload.design_edit = JSON.stringify(printed.edit);
                payload.design_doc = JSON.stringify(printed.doc);
                payload.design_model_path = printed.doc.garment || modelPath || DEFAULT_MODEL_PATH;
                payload.design_panel_labels = JSON.stringify(Object.fromEntries(printed.panels.map((panel) => [panel.id, panel.label])));

                for (const panel of printed.panels) {
                    payload[`design_panels[${panel.id}]`] = new File([panel.svg], `${panel.id}.svg`, { type: 'image/svg+xml' });
                }

                payload.has_design = true;

                if (vectorRemoved) {
                    payload.vector_removed = true;
                }
            } catch {
                if (designFile) {
                    payload.design_file = designFile;
                    payload.clear_sheet = true;
                    payload.has_design = true;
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
                setSubmitErrors(messages.length > 0 ? messages : ['The order could not be sent. Please try again.']);
            },
            onFinish: () => {
                setProcessing(false);
                setSubmitPercent(null);
            },
        };

        if (orderToEdit) {
            router.post(`/orders/${orderToEdit.id}`, { ...payload, _method: 'put' }, options);
        } else {
            router.post('/orders', payload, options);
        }
    };

    const goToCatalog = () => {
        router.visit('/catalog');
    };

    const alreadyAddedIds = orderItems.map(it => it.product.id);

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
    const artworkLabel = studio ? 'Studio design' : fileName ? baseName(fileName) : null;

    if (!initialProduct) {
        return (
            <div className="space-y-4">
                <h1 className="text-xl font-bold text-foreground">New Order</h1>
                <p className="text-sm text-muted-foreground">No products are available to order yet.</p>
                <button onClick={goToCatalog} className="px-4 py-2 text-sm border border-border rounded-lg">Back to catalog</button>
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
                <button type="button" onClick={goToCatalog} aria-label="Back to catalog" className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition-colors">
                    <ChevronLeft size={18} />
                </button>
                <div>
                    <h1 className="text-xl font-bold text-foreground">{orderToEdit ? 'Edit Order' : 'Bulk Order'}</h1>
                    <p className="text-sm text-muted-foreground">Mix different apparel types in a single order — each with its own size breakdown.</p>
                </div>
            </div>

            {notice && (
                <div role="status" className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-800">
                    <Info size={15} className="mt-0.5 flex-shrink-0 text-indigo-500" />
                    <p className="flex-1">{notice}</p>
                    <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="rounded p-0.5 text-indigo-500 hover:bg-indigo-100"><X size={14} /></button>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* ── Left: Form ── */}
                <div className="lg:col-span-2 space-y-4">
                    <Card className="p-4">
                        <h3 className="text-sm font-semibold text-foreground mb-1">Order name <span className="text-muted-foreground font-normal">(Optional)</span></h3>
                        <p className="text-xs text-muted-foreground mb-3">A short title you and the tailor can recognize. The order number is assigned automatically.</p>
                        <input
                            value={orderName}
                            onChange={e => setOrderName(e.target.value.slice(0, 80))}
                            placeholder="Friday team jerseys"
                            className="w-full px-3 py-2.5 text-sm bg-muted rounded-lg border border-border focus:border-indigo-300 focus:outline-none"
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
                        className="w-full flex items-center justify-center gap-2.5 py-3.5 rounded-xl border-2 border-dashed border-indigo-300 text-indigo-600 text-sm font-semibold hover:bg-indigo-50 hover:border-indigo-400 transition-all group"
                    >
                        <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center justify-center group-hover:bg-indigo-200 transition-colors">
                            <Plus size={13} />
                        </div>
                        Add Another Product Type
                    </button>

                    {/* Due Date */}
                    <Card className="p-4">
                        <div className="flex items-start justify-between mb-1">
                            <div>
                                <h3 className="text-sm font-semibold text-foreground">Expected Due Date <span className="text-red-500">*</span></h3>
                                <p className="text-xs text-muted-foreground mt-0.5">When do you need your order ready for collection?</p>
                            </div>
                            {dueDate && <button onClick={() => setDueDate(null)} className="text-xs text-muted-foreground hover:text-red-500 transition-colors">Clear</button>}
                        </div>
                        <div className="mt-3">
                            <CalendarPicker value={dueDate} onChange={setDueDate} label="" minDaysFromNow={5} />
                        </div>
                        {!dueDate && (
                            <p className="mt-2 text-xs text-amber-600 flex items-center gap-1.5">
                                <AlertTriangle size={12} /> A due date is required to proceed.
                            </p>
                        )}
                    </Card>

                    {/* Artwork: design it in the studio, or upload a finished file */}
                    <Card className="p-4">
                        <h3 className="text-sm font-semibold text-foreground mb-1">Artwork <span className="text-muted-foreground font-normal">(Optional)</span></h3>
                        <p className="text-xs text-muted-foreground mb-3">Design it in the studio, or upload a finished file. The shop print files are made from whichever you use, and a new choice replaces the old one.</p>

                        {studio ? (
                            <div className="flex flex-col gap-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 sm:flex-row sm:items-center">
                                <div className="h-24 w-[72px] flex-shrink-0 overflow-hidden rounded-lg border border-border bg-white">
                                    <img
                                        src={studio.preview}
                                        alt="Front of your studio design"
                                        className={studioSheet ? 'h-[200%] w-[200%] max-w-none' : 'h-full w-full object-contain'}
                                    />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-semibold text-foreground">{studio.name || 'Studio design'}</p>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        Designed in the studio
                                        {Array.isArray(studio.elements) ? ` · ${studio.elements.length} element${studio.elements.length === 1 ? '' : 's'}` : ''}
                                    </p>
                                    <p className="mt-0.5 text-xs text-muted-foreground">The shop receives the print layout saved with this design.</p>
                                </div>
                                <div className="flex flex-shrink-0 items-center gap-3 sm:flex-col sm:items-stretch sm:gap-1.5">
                                    <OpenDesignerButton {...designerProps} designId={studio.id} label="Edit design" variant="outline" />
                                    <button type="button" onClick={removeStudio} className="text-xs text-red-500 hover:underline">Remove design</button>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div
                                    role="button"
                                    tabIndex={0}
                                    aria-label="Upload a design file"
                                    onKeyDown={e => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            fileRef.current?.click();
                                        }
                                    }}
                                    onDragOver={e => {
                                        e.preventDefault();
                                        setDragging(true);
                                    }}
                                    onDragLeave={() => setDragging(false)}
                                    onDrop={e => {
                                        e.preventDefault();
                                        setDragging(false);
                                        handleFile(e.dataTransfer.files[0]);
                                    }}
                                    onClick={() => fileRef.current?.click()}
                                    className={`border-2 border-dashed rounded-xl p-7 text-center cursor-pointer transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${dragging ? 'border-primary bg-accent scale-[1.01]' : 'border-border hover:border-indigo-300 hover:bg-muted/30'}`}
                                >
                                    <input
                                        ref={fileRef}
                                        type="file"
                                        className="hidden"
                                        onChange={e => {
                                            handleFile(e.target.files?.[0]);
                                            // Picking the same file again after removing it must still fire.
                                            e.target.value = '';
                                        }}
                                        accept="image/*,.pdf,.ai,.eps,.svg"
                                    />
                                    {fileName ? (
                                        <div>
                                            <div className="flex items-center justify-center gap-3">
                                                <div className="w-9 h-9 rounded-lg bg-indigo-100 flex items-center justify-center">
                                                    <FileText size={16} className="text-indigo-600" />
                                                </div>
                                                <div className="text-left">
                                                    <p className="text-sm font-semibold text-foreground break-all">{baseName(fileName)}</p>
                                                    <button
                                                        type="button"
                                                        onClick={e => {
                                                            e.stopPropagation();
                                                            removeUpload();
                                                        }}
                                                        className="text-xs text-red-500 hover:underline mt-0.5"
                                                    >
                                                        Remove
                                                    </button>
                                                </div>
                                            </div>
                                            {fileProgress && (
                                                <div className="mx-auto mt-3 max-w-sm" onClick={e => e.stopPropagation()}>
                                                    <UploadMeter label={fileProgress.label} percent={fileProgress.percent} />
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <>
                                            <Upload size={26} className={`mx-auto mb-2.5 ${dragging ? 'text-primary' : 'text-muted-foreground'}`} />
                                            <p className="text-sm font-semibold text-foreground">Drop your design file here</p>
                                            <p className="text-xs text-muted-foreground mt-1">or <span className="text-indigo-600 font-medium">click to browse</span> · PNG, JPG, AI, PDF, EPS, SVG up to 300MB</p>
                                            <p className="text-xs text-muted-foreground mt-1">A picture is enough. The print file is made from it. Already have an Illustrator, PDF or SVG file? Upload that instead.</p>
                                        </>
                                    )}
                                </div>

                                <div className="mt-4 flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
                                    <span className="h-px flex-1 bg-border" />
                                    or
                                    <span className="h-px flex-1 bg-border" />
                                </div>
                                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <p className="text-xs text-muted-foreground sm:max-w-sm">
                                        Place text, logos and stickers on each piece of the garment and watch it on a 3D shirt.
                                        {fileName ? ' Saving a design replaces the file above.' : ''}
                                    </p>
                                    <OpenDesignerButton
                                        {...designerProps}
                                        label={fileName ? 'Design in the studio instead' : 'Design it in the studio'}
                                        variant={fileName ? 'outline' : 'primary'}
                                    />
                                </div>
                            </>
                        )}

                        {fileError && <p role="alert" className="mt-3 text-xs text-red-600">{fileError}</p>}
                        {orderItems.length > 1 && (studio || fileName) && (
                            <p className="mt-3 text-xs text-muted-foreground">
                                Artwork applies to the whole order and is previewed on {orderItems[0].product.name}, the first product.
                            </p>
                        )}
                    </Card>

                    {/* 3D Viewer */}
                    <Card className="p-4">
                        <h3 className="text-sm font-semibold text-foreground mb-1">3D Viewer <span className="text-muted-foreground font-normal">(Optional)</span></h3>
                        <p className="text-xs text-muted-foreground mb-3">Preview the shirt color and where your artwork sits. Collar, placket, and buttons use the trim color.</p>
                        <div className="flex items-center gap-2 mb-3">
                                <span className="text-xs text-muted-foreground">Collar and placket</span>
                                <button
                                    type="button"
                                    aria-pressed={trimColor === '#ffffff'}
                                    onClick={() => setTrimColor('#ffffff')}
                                    className={`px-3 py-1.5 text-sm border rounded-md ${trimColor === '#ffffff' ? 'border-indigo-600 bg-white text-foreground' : 'border-border bg-muted text-foreground'}`}
                                >
                                    White
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={trimColor === '#000000'}
                                    onClick={() => setTrimColor('#000000')}
                                    className={`px-3 py-1.5 text-sm border rounded-md ${trimColor === '#000000' ? 'border-indigo-600 bg-black text-white' : 'border-border bg-neutral-800 text-white'}`}
                                >
                                    Black
                                </button>
                        </div>
                        <ShirtViewer color={color} trimColor={trimColor} designUrl={designUrl} modelPath={modelPath} layout={shirtLayout} mapSleeves={mapSleeves} collarUrl={collarUrl} />
                    </Card>

                    {/* Special Instructions */}
                    <Card className="p-4">
                        <h3 className="text-sm font-semibold text-foreground mb-1">Special Instructions <span className="text-muted-foreground font-normal">(Optional)</span></h3>
                        <p className="text-xs text-muted-foreground mb-3">Fabric preferences, print placement, color codes, or any other production notes.</p>
                        <textarea
                            value={notes}
                            onChange={e => setNotes(e.target.value)}
                            placeholder="e.g. Print on left chest only, Pantone 286 C for the logo, 100% cotton preferred..."
                            rows={4}
                            className="w-full px-3 py-2.5 text-sm bg-muted rounded-lg border border-border focus:border-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-100 resize-none transition-all placeholder:text-muted-foreground"
                        />
                    </Card>
                </div>

                {/* ── Right: Order Summary ── */}
                <div className="space-y-4">
                    <Card className="p-4 sticky top-4">
                        <h3 className="text-sm font-bold text-foreground mb-4">Order Summary</h3>

                        {/* Per-product breakdown */}
                        {totalQty > 0 ? (
                            <div className="space-y-3 mb-4">
                                {orderItems.map(item => {
                                    const qty = Object.values(item.sizes).reduce((a, b) => a + b, 0);

                                    if (qty === 0) {
return null;
}

                                    const itemSubtotal = qty * item.product.basePrice;
                                    const activeSizes = BULK_SIZES.filter(s => item.sizes[s] > 0);

                                    return (
                                        <div key={item.uid} className="rounded-lg border border-border/60 overflow-hidden">
                                            <div className="flex items-center gap-2 px-3 py-2 bg-muted/30 border-b border-border/60">
                                                <Package size={11} className="text-indigo-500" />
                                                <span className="text-xs font-bold text-foreground truncate">{item.product.name}</span>
                                                <span className="ml-auto text-xs font-bold text-indigo-600 tabular-nums">RM{itemSubtotal.toLocaleString()}</span>
                                            </div>
                                            <div className="px-3 py-2 space-y-0.5">
                                                {activeSizes.map(s => (
                                                    <div key={s} className="flex items-center justify-between text-xs py-0.5">
                                                        <div className="flex items-center gap-2">
                                                            <span className="w-6 h-6 rounded bg-indigo-600 text-white font-bold flex items-center justify-center text-[10px]">{s}</span>
                                                            <span className="text-foreground font-medium">{item.sizes[s]} pcs</span>
                                                        </div>
                                                        <span className="text-muted-foreground/60 text-[10px]">RM{item.product.basePrice} each</span>
                                                        <span className="font-bold text-indigo-600 tabular-nums">RM{(item.sizes[s] * item.product.basePrice).toLocaleString()}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="mb-4 py-5 rounded-lg bg-muted/50 flex flex-col items-center text-center">
                                <Layers size={22} className="text-muted-foreground/40 mb-1.5" />
                                <p className="text-xs text-muted-foreground font-medium">No sizes selected yet</p>
                                <p className="text-xs text-muted-foreground/70 mt-0.5">Add quantities to the size breakdowns.</p>
                            </div>
                        )}

                        {/* Totals */}
                        <div className="space-y-2.5 text-sm border-t border-border pt-3">
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Products</span>
                                <span className="font-medium text-foreground">{orderItems.length} type{orderItems.length > 1 ? 's' : ''}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Total pieces</span>
                                <span className={`font-bold tabular-nums ${totalQty > 0 ? 'text-indigo-600' : 'text-muted-foreground'}`}>{totalQty} pcs</span>
                            </div>
                            <div className="flex justify-between gap-3">
                                <span className="text-muted-foreground">Artwork</span>
                                <span className={`truncate text-right font-medium ${artworkLabel ? 'text-foreground' : 'text-muted-foreground'}`} title={artworkLabel ?? undefined}>{artworkLabel ?? 'None'}</span>
                            </div>
                            <div className="flex justify-between border-t border-border pt-2.5">
                                <span className="font-semibold text-foreground">Subtotal</span>
                                <span className="font-bold text-foreground text-base tabular-nums">RM{subtotal.toLocaleString()}</span>
                            </div>
                        </div>

                        {totalQty > 0 && (
                            <div className="mt-3 rounded-xl overflow-hidden border border-indigo-200">
                                <div className="bg-indigo-600 px-4 py-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-indigo-100">Deposit required later</span>
                                        <span className="text-lg font-black text-white tabular-nums">RM{deposit.toFixed(0)}</span>
                                    </div>
                                    <p className="text-xs text-indigo-300 mt-0.5">{Math.round(depositRate * 100)}% of subtotal · paid after acceptance</p>
                                </div>
                                <div className="bg-indigo-50 px-4 py-2.5 flex items-center justify-between">
                                    <span className="text-xs text-indigo-600 font-medium">Balance on collection</span>
                                    <span className="text-sm font-bold text-indigo-700 tabular-nums">RM{remaining}</span>
                                </div>
                            </div>
                        )}

                        {/* Due date in summary */}
                        {dueDate ? (
                            <div className="mt-3 flex items-center gap-3 px-3.5 py-3 rounded-lg border border-border bg-muted/40">
                                <Calendar size={15} className="text-indigo-500 flex-shrink-0" />
                                <div className="flex-1 min-w-0">
                                    <p className="text-xs text-muted-foreground">Expected due date</p>
                                    <p className="text-xs font-bold text-foreground mt-0.5">
                                        {formatDueDate(dueDate)}
                                    </p>
                                </div>
                                {(() => {
 const u = urgencyMeta(dueDate);

 return u ? <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border flex-shrink-0 ${u.color} ${u.bg} ${u.border}`}>{u.label}</span> : null; 
})()}
                            </div>
                        ) : (
                            <div className="mt-3 flex items-center gap-2 px-3.5 py-3 rounded-lg border border-dashed border-amber-300 bg-amber-50">
                                <Calendar size={14} className="text-amber-500 flex-shrink-0" />
                                <p className="text-xs text-amber-700 font-medium">No due date selected</p>
                            </div>
                        )}

                        {submitErrors.length > 0 && (
                            <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                                <p className="font-semibold">The order was not sent.</p>
                                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                                    {submitErrors.map((message, index) => <li key={index}>{message}</li>)}
                                </ul>
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={submitOrder}
                            disabled={!canCheckout || processing || fileProgress !== null}
                            className="w-full mt-4 py-2.5 bg-primary text-primary-foreground text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm flex items-center justify-center gap-2"
                        >
                            {processing ? (submitPercent !== null ? `Submitting ${submitPercent}%` : 'Submitting...') : (orderToEdit ? 'Resubmit Order Request' : 'Submit Order Request')} <ArrowRight size={15} />
                        </button>
                        {processing && <UploadMeter label="Sending the order" percent={submitPercent} />}
                        {!canCheckout ? (
                            <p className="text-xs text-center text-muted-foreground mt-1.5">
                                {totalQty === 0 ? 'Add quantities to continue' : !dueDate ? 'Select a due date to continue' : 'All products need at least one size'}
                            </p>
                        ) : fileProgress !== null && (
                            <p className="text-xs text-center text-muted-foreground mt-1.5">Preparing your file. You can send the order in a moment.</p>
                        )}
                        <button type="button" onClick={goToCatalog} className="w-full mt-2 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
                            Back to Catalog
                        </button>
                    </Card>

                    <Card className="p-4">
                        <div className="flex items-start gap-3">
                            <Info size={16} className="text-indigo-500 mt-0.5 flex-shrink-0" />
                            <div>
                                <p className="text-xs font-semibold text-foreground">How it works</p>
                                <ol className="text-xs text-muted-foreground mt-1.5 space-y-1 list-decimal list-inside">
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
