import { router, usePage } from '@inertiajs/react';
import {
    Plus,
    Edit2,
    Archive,
    ArchiveRestore,
    X,
    Search,
    Package,
} from 'lucide-react';
import { useState, useMemo } from 'react';
import InputError from '@/components/input-error';
import { Card } from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { formatRM } from '@/lib/money';
import type { ProductSize } from '@/lib/sizes';

type Products = {
    id: string;
    name: string;
    category: string;
    basePrice: number;
    depositRate?: number;
    description: string;
    available: boolean;
    archived?: boolean;
    image: string;
    rating: number;
    sizes?: ProductSize[];
    fabric?: string | null;
    colours?: string | null;
    leadTime?: string | null;
    minimumOrder?: string | null;
};

type StickerRow = {
    id: string;
    name: string;
    slug: string;
    category: string;
    tags: string[];
    svg: string;
    active: boolean;
};

/** A number box: empty while nothing is typed, so it never starts with a 0 to type around. */
type Amount = number | '';

const amount = (typed: string): Amount =>
    Number.isNaN(parseFloat(typed)) ? '' : parseFloat(typed);

type SizeRow = { code: string; surcharge: Amount; chest: string };

/** What the server said about a form, by field name. */
type Errors = Record<string, string>;

type ProductFormData = {
    name: string;
    category: string;
    basePrice: Amount;
    depositRate: Amount;
    description: string;
    available: boolean;
    image: string;
    rating: number;
    orders: number;
    sizes: SizeRow[];
    fabric: string;
    colours: string;
    leadTime: string;
    minimumOrder: string;
};

const DEFAULT_SIZES: SizeRow[] = [
    { code: 'XS', surcharge: 0, chest: 'Extra Small — fits 28–30" chest' },
    { code: 'S', surcharge: 0, chest: 'Small — fits 34–36" chest' },
    { code: 'M', surcharge: 0, chest: 'Medium — fits 38–40" chest' },
    { code: 'L', surcharge: 0, chest: 'Large — fits 42–44" chest' },
    { code: 'XL', surcharge: 0, chest: 'Extra Large — fits 46–48" chest' },
    { code: 'XXL', surcharge: 0, chest: 'Double XL — fits 50–52" chest' },
];

const emptyForm: ProductFormData = {
    name: '',
    category: 'Shirts',
    basePrice: '',
    depositRate: 50,
    description: '',
    available: true,
    image: '',
    rating: 0,
    orders: 0,
    sizes: DEFAULT_SIZES,
    fabric: '',
    colours: '',
    leadTime: '',
    minimumOrder: '',
};

export default function ManageCatalog() {
    const { props } = usePage<{
        products?: Products[];
        stickers?: StickerRow[];
    }>();
    const products = useMemo(() => props.products ?? [], [props.products]);
    const stickers = props.stickers ?? [];

    const [search, setSearch] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('All');
    const [showArchived, setShowArchived] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [editProd, setEditProd] = useState<Products | null>(null);
    const [form, setForm] = useState<ProductFormData>(emptyForm);
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [formErrors, setFormErrors] = useState<Errors>({});
    const [stickerForm, setStickerForm] = useState({
        name: '',
        category: 'Badges',
        tags: '',
        svg: '',
        active: true,
    });
    const [stickerErrors, setStickerErrors] = useState<Errors>({});
    // One change at a time, so a double tap cannot switch a product on and straight off again.
    const [busy, setBusy] = useState(false);
    const once = {
        onStart: () => setBusy(true),
        onFinish: () => setBusy(false),
    };

    const categories = useMemo(() => {
        const names = Array.from(new Set(products.map((p) => p.category)));

        return ['All', ...names.sort()];
    }, [products]);

    const filtered = products.filter((p) => {
        const matchesSearch = p.name
            .toLowerCase()
            .includes(search.toLowerCase());
        const matchesCategory =
            categoryFilter === 'All' || p.category === categoryFilter;

        return (
            matchesSearch && matchesCategory && (showArchived || !p.archived)
        );
    });

    const resetForm = () => {
        setForm(emptyForm);
        setEditProd(null);
        setImagePreview(null);
        setImageFile(null);
        setFormErrors({});
    };

    const openAdd = () => {
        resetForm();
        setShowForm(true);
    };

    const openEdit = (prod: Products) => {
        resetForm();
        setEditProd(prod);
        setForm({
            name: prod.name,
            category: prod.category,
            basePrice: prod.basePrice,
            // The rate is a fraction; 0.55 * 100 is 55.00000000000001, so it is rounded for the box.
            depositRate:
                Math.round((prod.depositRate ?? 0.5) * 100 * 100) / 100,
            description: prod.description,
            available: prod.available,
            image: prod.image,
            rating: prod.rating,
            orders: 0,
            fabric: prod.fabric ?? '',
            colours: prod.colours ?? '',
            leadTime: prod.leadTime ?? '',
            minimumOrder: prod.minimumOrder ?? '',
            sizes: prod.sizes?.length
                ? prod.sizes.map((size) => ({
                      code: size.code,
                      surcharge: size.surcharge,
                      chest: size.chest ?? '',
                  }))
                : DEFAULT_SIZES,
        });
        setImagePreview(prod.image || null);
        setShowForm(true);
    };

    const handleCloseForm = () => {
        setShowForm(false);
        resetForm();
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        const payload = {
            name: form.name,
            category: form.category,
            base_price: form.basePrice,
            deposit_rate: form.depositRate === '' ? '' : form.depositRate / 100,
            description: form.description,
            available: form.available,
            rating: form.rating || 0,
            sizes: form.sizes,
            fabric: form.fabric,
            colours: form.colours,
            lead_time: form.leadTime,
            minimum_order: form.minimumOrder,
            image: imageFile,
        };

        const options = {
            ...once,
            forceFormData: true,
            preserveScroll: true,
            onSuccess: handleCloseForm,
            onError: setFormErrors,
        };

        if (editProd) {
            router.post(
                `/products/${editProd.id}`,
                { ...payload, _method: 'put' },
                options,
            );
        } else {
            router.post('/products', payload, options);
        }
    };

    const change = (path: string) =>
        router.post(path, {}, { ...once, preserveScroll: true });

    const handleArchive = (id: string) => {
        if (
            !confirm(
                'Archive this product? It leaves the catalog and cannot be ordered. Past orders keep it, and you can restore it.',
            )
        ) {
            return;
        }

        change(`/products/${id}/archive`);
    };

    const saveSticker = (event: React.FormEvent) => {
        event.preventDefault();
        router.post('/stickers', stickerForm, {
            ...once,
            preserveScroll: true,
            onError: setStickerErrors,
            onSuccess: () => {
                setStickerErrors({});
                setStickerForm({
                    name: '',
                    category: 'Badges',
                    tags: '',
                    svg: '',
                    active: true,
                });
            },
        });
    };

    const updateSize = (index: number, patch: Partial<SizeRow>) =>
        setForm((prev) => ({
            ...prev,
            sizes: prev.sizes.map((size, i) =>
                i === index ? { ...size, ...patch } : size,
            ),
        }));

    const updateForm = (
        field: keyof ProductFormData,
        value: string | number | boolean,
    ) => {
        setForm((prev) => ({ ...prev, [field]: value }));
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="page-title">Catalog</h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        Add, edit, and manage your apparel offerings.
                    </p>
                </div>
                <button
                    onClick={openAdd}
                    className="flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-colors"
                >
                    <Plus size={16} /> Add product
                </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
                <div className="relative max-w-xs min-w-48 flex-1">
                    <Search
                        size={14}
                        className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        aria-label="Search products"
                        placeholder="Search products..."
                        className="min-h-11 w-full rounded-lg border border-border bg-card py-2 pr-4 pl-9 text-sm transition-all focus:border-ring focus:ring-2 focus:ring-ring/20 focus:outline-none"
                    />
                </div>
                <label className="flex min-h-11 items-center gap-2 text-xs text-muted-foreground">
                    <input
                        type="checkbox"
                        checked={showArchived}
                        onChange={(e) => setShowArchived(e.target.checked)}
                    />
                    Show archived
                </label>
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-card p-1">
                    {categories.map((cat) => (
                        <button
                            key={cat}
                            onClick={() => setCategoryFilter(cat)}
                            aria-pressed={categoryFilter === cat}
                            className={`min-h-9 rounded-md px-3 text-xs font-medium whitespace-nowrap transition-all ${categoryFilter === cat ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                            {cat}
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
                {filtered.map((prod) => (
                    <Card
                        key={prod.id}
                        className={`gap-0 overflow-hidden py-0 ${prod.archived ? 'opacity-60' : ''}`}
                    >
                        <div className="relative">
                            <img
                                src={prod.image}
                                alt={prod.name}
                                className="h-36 w-full bg-muted object-cover"
                                onError={(e) => {
                                    (e.target as HTMLImageElement).src =
                                        '/products-images/placeholder.jpg';
                                }}
                            />
                            <div
                                className={`absolute top-2.5 right-2.5 rounded-full px-2 py-1 text-xs font-semibold ${prod.available ? 'bg-done-bg text-done' : 'bg-muted text-muted-foreground'}`}
                            >
                                {prod.archived
                                    ? 'Archived'
                                    : prod.available
                                      ? 'Available'
                                      : 'Unavailable'}
                            </div>
                        </div>
                        <div className="p-4">
                            <div className="mb-2 flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-foreground">
                                        {prod.name}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {prod.category}
                                    </p>
                                </div>
                                <span className="shrink-0 text-sm font-bold text-foreground">
                                    {formatRM(prod.basePrice)}
                                </span>
                            </div>
                            <p className="mb-3 line-clamp-2 text-xs text-muted-foreground">
                                {prod.description}
                            </p>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() =>
                                        change(
                                            `/products/${prod.id}/availability`,
                                        )
                                    }
                                    disabled={busy}
                                    className={`min-h-11 flex-1 rounded-lg border border-border text-xs font-semibold transition-colors hover:bg-muted disabled:opacity-50 ${prod.available ? 'text-muted-foreground' : 'text-done'}`}
                                >
                                    {prod.available ? 'Deactivate' : 'Activate'}
                                </button>
                                <button
                                    title="Edit"
                                    aria-label={`Edit ${prod.name}`}
                                    onClick={() => openEdit(prod)}
                                    className="flex size-11 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                >
                                    <Edit2 size={14} />
                                </button>
                                {prod.archived ? (
                                    <button
                                        onClick={() =>
                                            change(
                                                `/products/${prod.id}/restore`,
                                            )
                                        }
                                        disabled={busy}
                                        title="Restore"
                                        aria-label={`Restore ${prod.name}`}
                                        className="flex size-11 items-center justify-center rounded-lg border border-border text-done transition-colors hover:bg-muted disabled:opacity-50"
                                    >
                                        <ArchiveRestore size={14} />
                                    </button>
                                ) : (
                                    <button
                                        onClick={() => handleArchive(prod.id)}
                                        disabled={busy}
                                        title="Archive"
                                        aria-label={`Archive ${prod.name}`}
                                        className="flex size-11 items-center justify-center rounded-lg border border-border text-late transition-colors hover:bg-muted disabled:opacity-50"
                                    >
                                        <Archive size={14} />
                                    </button>
                                )}
                            </div>
                        </div>
                    </Card>
                ))}
            </div>

            {filtered.length === 0 && (
                <div className="py-16 text-center">
                    <Package
                        size={40}
                        className="mx-auto mb-3 text-muted-foreground"
                    />
                    <p className="text-sm font-medium text-muted-foreground">
                        No products found
                    </p>
                </div>
            )}

            <Dialog
                open={showForm}
                onOpenChange={(next) => !next && handleCloseForm()}
            >
                <DialogContent className="max-h-[90vh] gap-0 overflow-y-auto p-0 sm:max-w-lg [&>*]:min-w-0">
                    <DialogHeader className="border-b border-border p-5">
                        <DialogTitle>
                            {editProd ? 'Edit product' : 'Add a product'}
                        </DialogTitle>
                        <DialogDescription className="sr-only">
                            Name, price, deposit, sizes and picture for this
                            product.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleSubmit} className="space-y-3 p-5">
                        {[
                            {
                                label: 'Product Name',
                                placeholder: 'e.g. Classic Dress Shirt',
                                field: 'name' as const,
                                error: 'name',
                                type: 'text',
                            },
                            {
                                label: 'Category',
                                placeholder: 'e.g. Shirts',
                                field: 'category' as const,
                                error: 'category',
                                type: 'select',
                                options: Array.from(
                                    new Set([
                                        'Shirts',
                                        'Collarless',
                                        'Collared',
                                        'V-Neck',
                                        'Muslimah',
                                        'Suits',
                                        ...products.map((p) => p.category),
                                    ]),
                                ),
                            },
                            {
                                label: 'Base Price (RM)',
                                placeholder: '0.00',
                                field: 'basePrice' as const,
                                error: 'base_price',
                                type: 'number',
                            },
                            {
                                label: 'Deposit Rate (%)',
                                placeholder: '50',
                                field: 'depositRate' as const,
                                error: 'deposit_rate',
                                type: 'number',
                            },
                        ].map((f) => (
                            <div key={f.field}>
                                <label
                                    htmlFor={`product-${f.field}`}
                                    className="mb-1 block text-xs font-semibold text-foreground"
                                >
                                    {f.label}
                                </label>
                                {f.type === 'select' ? (
                                    <select
                                        id={`product-${f.field}`}
                                        value={form[f.field] as string}
                                        onChange={(e) =>
                                            updateForm(f.field, e.target.value)
                                        }
                                        className="w-full rounded-lg border border-input bg-[var(--field)] px-3 py-2 text-sm text-foreground transition-all focus:border-ring focus:outline-none"
                                    >
                                        {f.options!.map((opt) => (
                                            <option key={opt} value={opt}>
                                                {opt}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <input
                                        id={`product-${f.field}`}
                                        type={f.type}
                                        step={
                                            f.field === 'basePrice'
                                                ? '0.01'
                                                : undefined
                                        }
                                        min={
                                            f.type === 'number' ? 0 : undefined
                                        }
                                        value={form[f.field] as string | number}
                                        onChange={(e) =>
                                            updateForm(
                                                f.field,
                                                f.type === 'number'
                                                    ? amount(e.target.value)
                                                    : e.target.value,
                                            )
                                        }
                                        placeholder={f.placeholder}
                                        className="w-full rounded-lg border border-input bg-[var(--field)] px-3 py-2 text-sm transition-all focus:border-ring focus:outline-none"
                                    />
                                )}
                                <InputError
                                    className="mt-1"
                                    message={formErrors[f.error]}
                                />
                            </div>
                        ))}
                        <div>
                            <label
                                htmlFor="product-description"
                                className="mb-1 block text-xs font-semibold text-foreground"
                            >
                                Description
                            </label>
                            <textarea
                                id="product-description"
                                value={form.description}
                                onChange={(e) =>
                                    updateForm('description', e.target.value)
                                }
                                placeholder="Product description..."
                                rows={3}
                                className="w-full resize-none rounded-lg border border-input bg-[var(--field)] px-3 py-2.5 text-sm placeholder:text-muted-foreground focus:border-ring focus:outline-none"
                            />
                        </div>
                        <div className="space-y-3 rounded-lg border border-border p-3">
                            <p className="text-xs text-muted-foreground">
                                Shown on the cut&apos;s page. Leave a box empty
                                and the page says &quot;To be confirmed&quot;.
                                These never change a price.
                            </p>
                            {(
                                [
                                    ['fabric', 'Fabric', 'e.g. Cotton'],
                                    ['colours', 'Colours', 'e.g. Navy, white'],
                                    [
                                        'leadTime',
                                        'Usual lead time',
                                        'e.g. 2 weeks',
                                    ],
                                    [
                                        'minimumOrder',
                                        'Minimum order',
                                        'e.g. 12 pieces',
                                    ],
                                ] as const
                            ).map(([key, label, hint]) => (
                                <div key={key}>
                                    <label
                                        htmlFor={`product-${key}`}
                                        className="mb-1 block text-xs font-semibold text-foreground"
                                    >
                                        {label}
                                    </label>
                                    <input
                                        id={`product-${key}`}
                                        value={form[key]}
                                        onChange={(e) =>
                                            updateForm(key, e.target.value)
                                        }
                                        placeholder={hint}
                                        className="w-full rounded-lg border border-input bg-[var(--field)] px-3 py-2 text-sm focus:border-ring focus:outline-none"
                                    />
                                </div>
                            ))}
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-semibold text-foreground">
                                Sizes and surcharges
                            </label>
                            <p className="mb-2 text-xs text-muted-foreground">
                                The surcharge is added to the base price for
                                each piece of that size. The chest note is shown
                                to the customer.
                            </p>
                            <div className="space-y-2">
                                {form.sizes.map((size, index) => (
                                    <div
                                        key={index}
                                        className="flex items-center gap-2"
                                    >
                                        <input
                                            aria-label="Size code"
                                            value={size.code}
                                            maxLength={6}
                                            onChange={(e) =>
                                                updateSize(index, {
                                                    code: e.target.value.toUpperCase(),
                                                })
                                            }
                                            placeholder="3XL"
                                            className="w-16 rounded-lg border border-input bg-[var(--field)] px-2 py-1.5 text-sm focus:outline-none"
                                        />
                                        <input
                                            aria-label="Surcharge (RM)"
                                            type="number"
                                            min={0}
                                            step="0.01"
                                            value={size.surcharge}
                                            onChange={(e) =>
                                                updateSize(index, {
                                                    surcharge: amount(
                                                        e.target.value,
                                                    ),
                                                })
                                            }
                                            className="w-20 rounded-lg border border-input bg-[var(--field)] px-2 py-1.5 text-sm focus:outline-none"
                                        />
                                        <input
                                            aria-label="Chest or fit note"
                                            value={size.chest}
                                            maxLength={80}
                                            onChange={(e) =>
                                                updateSize(index, {
                                                    chest: e.target.value,
                                                })
                                            }
                                            placeholder='e.g. fits 54–56" chest'
                                            className="min-w-0 flex-1 rounded-lg border border-input bg-[var(--field)] px-2 py-1.5 text-sm focus:outline-none"
                                        />
                                        <button
                                            type="button"
                                            disabled={form.sizes.length <= 1}
                                            onClick={() =>
                                                setForm((prev) => ({
                                                    ...prev,
                                                    sizes: prev.sizes.filter(
                                                        (_, i) => i !== index,
                                                    ),
                                                }))
                                            }
                                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted disabled:opacity-30"
                                            title="Remove size"
                                            aria-label="Remove size"
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                            <button
                                type="button"
                                disabled={form.sizes.length >= 12}
                                onClick={() =>
                                    setForm((prev) => ({
                                        ...prev,
                                        sizes: [
                                            ...prev.sizes,
                                            {
                                                code: '',
                                                surcharge: 0,
                                                chest: '',
                                            },
                                        ],
                                    }))
                                }
                                className="mt-2 text-xs font-medium text-primary disabled:opacity-40"
                            >
                                + Add a size
                            </button>
                            {/* One line per problem: which row it is about is clear from the words. */}
                            {[
                                ...new Set(
                                    Object.keys(formErrors)
                                        .filter((key) =>
                                            key.startsWith('sizes'),
                                        )
                                        .map((key) => formErrors[key]),
                                ),
                            ].map((message) => (
                                <InputError
                                    key={message}
                                    className="mt-1"
                                    message={message}
                                />
                            ))}
                        </div>
                        <div>
                            <label
                                htmlFor="product-image"
                                className="mb-1 block text-xs font-semibold text-foreground"
                            >
                                Product Image (JPG, PNG or WebP, up to 4 MB)
                            </label>
                            <input
                                id="product-image"
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={(event) => {
                                    const file =
                                        event.target.files?.[0] ?? null;
                                    setImageFile(file);

                                    if (file) {
                                        setImagePreview(
                                            URL.createObjectURL(file),
                                        );
                                    }
                                }}
                                className="file-field"
                            />
                            <InputError
                                className="mt-1"
                                message={formErrors.image}
                            />
                            {imagePreview && (
                                <div className="mt-2 h-24 w-full overflow-hidden rounded-lg border border-border bg-muted">
                                    <img
                                        src={imagePreview}
                                        alt="Preview"
                                        className="h-full w-full object-cover"
                                        onError={(e) => {
                                            (
                                                e.target as HTMLImageElement
                                            ).style.display = 'none';
                                        }}
                                    />
                                </div>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            <input
                                id="available-toggle"
                                type="checkbox"
                                checked={form.available}
                                onChange={(e) =>
                                    updateForm('available', e.target.checked)
                                }
                                className="accent-primary"
                            />
                            <label
                                htmlFor="available-toggle"
                                className="text-xs font-semibold text-foreground"
                            >
                                Available for orders
                            </label>
                        </div>
                        <div className="flex gap-3 pt-2">
                            <button
                                type="button"
                                onClick={handleCloseForm}
                                className="min-h-11 flex-1 rounded-lg border border-border text-sm font-medium text-muted-foreground transition-colors hover:bg-muted"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={busy}
                                className="min-h-11 flex-1 rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition-colors disabled:opacity-50"
                            >
                                {busy
                                    ? 'Saving…'
                                    : editProd
                                      ? 'Save changes'
                                      : 'Add product'}
                            </button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            <Card className="space-y-4 p-5">
                <div>
                    <h2 className="text-sm font-semibold text-foreground">
                        Stickers
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        SVG artwork used by the designer. Inactive stickers stay
                        on old designs but leave the library.
                    </p>
                </div>
                <form
                    onSubmit={saveSticker}
                    className="grid grid-cols-1 gap-3 md:grid-cols-2"
                >
                    <input
                        value={stickerForm.name}
                        onChange={(event) =>
                            setStickerForm({
                                ...stickerForm,
                                name: event.target.value,
                            })
                        }
                        aria-label="Name"
                        placeholder="Name"
                        className="rounded-lg border border-input bg-[var(--field)] px-3 py-2 text-sm"
                        required
                    />
                    <input
                        value={stickerForm.category}
                        onChange={(event) =>
                            setStickerForm({
                                ...stickerForm,
                                category: event.target.value,
                            })
                        }
                        aria-label="Category"
                        placeholder="Category"
                        className="rounded-lg border border-input bg-[var(--field)] px-3 py-2 text-sm"
                        required
                    />
                    <input
                        value={stickerForm.tags}
                        onChange={(event) =>
                            setStickerForm({
                                ...stickerForm,
                                tags: event.target.value,
                            })
                        }
                        aria-label="Tags, comma separated"
                        placeholder="Tags, comma separated"
                        className="rounded-lg border border-input bg-[var(--field)] px-3 py-2 text-sm md:col-span-2"
                    />
                    <textarea
                        value={stickerForm.svg}
                        onChange={(event) =>
                            setStickerForm({
                                ...stickerForm,
                                svg: event.target.value,
                            })
                        }
                        aria-label="Paste SVG markup"
                        placeholder="Paste SVG markup"
                        className="min-h-24 rounded-lg border border-input bg-[var(--field)] px-3 py-2 text-sm md:col-span-2"
                        required
                    />
                    {Object.values(stickerErrors).map((message) => (
                        <InputError
                            key={message}
                            className="md:col-span-2"
                            message={message}
                        />
                    ))}
                    <button
                        type="submit"
                        disabled={busy}
                        className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50 md:col-span-2"
                    >
                        Add sticker
                    </button>
                </form>
                <div className="divide-y divide-border">
                    {stickers.map((sticker) => (
                        <div
                            key={sticker.id}
                            className="flex items-center gap-3 py-2"
                        >
                            <img
                                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(sticker.svg)}`}
                                alt=""
                                className="size-10 rounded-md bg-white p-1"
                            />
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-foreground">
                                    {sticker.name}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {sticker.category} ·{' '}
                                    {sticker.active ? 'Active' : 'Hidden'}
                                </p>
                            </div>
                            <button
                                onClick={() =>
                                    change(`/stickers/${sticker.id}/active`)
                                }
                                disabled={busy}
                                aria-label={`${sticker.active ? 'Hide' : 'Show'} ${sticker.name}`}
                                className="min-h-11 px-3 text-xs font-semibold text-primary disabled:opacity-50"
                            >
                                {sticker.active ? 'Hide' : 'Show'}
                            </button>
                        </div>
                    ))}
                </div>
            </Card>
        </div>
    );
}
