import { Link, usePage } from '@inertiajs/react';
import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Garment3D } from '@/components/atelier/Garment3D';
import { garmentFor, productPicture } from '@/lib/garments';
import { formatRM } from '@/lib/money';
import { cn } from '@/lib/utils';

type CatalogProduct = {
    id: string;
    name: string;
    category: string;
    image: string;
    modelPath?: string | null;
    description: string;
    basePrice: number;
    available: boolean;
};

function ProductCard({
    product,
    canOrder,
    live,
    onLive,
}: {
    product: CatalogProduct;
    canOrder: boolean;
    /** True while this card's garment is turning in 3D. Only one card is live at a time. */
    live: boolean;
    onLive: (on: boolean) => void;
}) {
    const garment = garmentFor(product.modelPath, product.name);
    const picture = productPicture(product);
    const href = `/order-form?product=${product.id}`;
    const open = canOrder && product.available;
    const tile = (
        <div
            className="relative aspect-[5/6] overflow-hidden rounded-[2rem] bg-card texture-lamp"
            onPointerEnter={(e) => e.pointerType === 'mouse' && onLive(true)}
            onPointerLeave={() => onLive(false)}
        >
            <span
                aria-hidden
                className="border-line absolute inset-x-[14%] bottom-[9%] h-[7%] rounded-[50%] border border-dashed"
            />
            {live && garment.model ? (
                <Garment3D
                    model={garment.model}
                    poster={picture}
                    posterClass="scale-[1.1]"
                    colour={garment.colour}
                    eager
                    zoom={1.04}
                    label={`${product.name}, turning`}
                    className="absolute inset-0"
                />
            ) : (
                <img
                    src={picture}
                    alt={product.name}
                    loading="lazy"
                    draggable={false}
                    className="absolute inset-0 h-full w-full scale-[1.1] object-contain"
                />
            )}
        </div>
    );

    return (
        <li className="flex flex-col">
            {open ? (
                <Link href={href} tabIndex={-1} aria-hidden>
                    {tile}
                </Link>
            ) : (
                tile
            )}
            <div className="mt-4 flex flex-1 flex-col gap-2">
                <p className="text-sm text-muted-foreground">
                    {product.category}
                </p>
                <h2 className="font-display text-[28px] leading-tight font-bold">
                    {product.name}
                </h2>
                <p className="line-clamp-2 max-w-[40ch] text-muted-foreground">
                    {product.description}
                </p>
                <Link
                    href={`/cuts/${product.id}`}
                    className="inline-flex min-h-11 items-center self-start text-sm font-semibold underline"
                >
                    Details and sizes
                </Link>
                <div className="mt-auto flex items-center justify-between gap-3 pt-3">
                    <p className="flex items-baseline gap-1.5">
                        <span className="text-sm text-muted-foreground">
                            From
                        </span>
                        <b className="font-display text-[26px] leading-none font-bold">
                            {formatRM(product.basePrice)}
                        </b>
                    </p>
                    {canOrder &&
                        (product.available ? (
                            <Link
                                href={href}
                                className="inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-transform hover:-translate-y-px"
                            >
                                Order this
                            </Link>
                        ) : (
                            <span className="text-sm font-medium text-muted-foreground">
                                Not available now
                            </span>
                        ))}
                </div>
            </div>
        </li>
    );
}

export default function ApparelCatalog({
    products = [],
}: {
    products?: CatalogProduct[];
}) {
    const role = (usePage().props as { auth?: { user?: { role?: string } } })
        .auth?.user?.role;
    const [search, setSearch] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [liveId, setLiveId] = useState<string | null>(null);
    const intent = useRef(0);
    const categoryNames = [
        'All',
        ...Array.from(new Set(products.map((product) => product.category))),
    ];

    const filtered = products.filter(
        (p) =>
            (selectedCategory === 'All' || p.category === selectedCategory) &&
            (search === '' ||
                p.name.toLowerCase().includes(search.toLowerCase())),
    );

    // A short pause before a card comes alive, so sweeping the mouse across the page does not start four scenes.
    const wake = (id: string, on: boolean) => {
        window.clearTimeout(intent.current);

        if (on) {
            intent.current = window.setTimeout(() => setLiveId(id), 160);
        } else {
            setLiveId((current) => (current === id ? null : current));
        }
    };

    useEffect(() => () => window.clearTimeout(intent.current), []);

    return (
        <div className="space-y-10">
            <div className="max-w-2xl">
                <h1 className="font-display text-[clamp(2.6rem,6vw,4.6rem)] leading-[1] font-bold tracking-tight">
                    Pick a cut.
                </h1>
                <p className="mt-4 text-lg text-muted-foreground">
                    {role === 'tailor'
                        ? 'This is what customers see. Change it under Manage catalog.'
                        : 'Prices are per piece. You choose sizes and artwork on the next screen.'}
                </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative sm:max-w-xs sm:flex-1">
                    <label htmlFor="catalog-search" className="sr-only">
                        Search products
                    </label>
                    <Search
                        size={15}
                        aria-hidden
                        className="absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                        id="catalog-search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search products"
                        className="min-h-11 w-full rounded-full border border-input bg-card pr-4 pl-10 text-sm"
                    />
                </div>
                <div
                    role="group"
                    aria-label="Category"
                    className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
                >
                    {categoryNames.map((categoryName) => (
                        <button
                            key={categoryName}
                            type="button"
                            aria-pressed={selectedCategory === categoryName}
                            onClick={() => setSelectedCategory(categoryName)}
                            className={cn(
                                'min-h-11 flex-shrink-0 rounded-full border px-5 text-sm font-medium transition-colors',
                                selectedCategory === categoryName
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-line/50 bg-card text-foreground hover:border-foreground/50',
                            )}
                        >
                            {categoryName}
                        </button>
                    ))}
                </div>
            </div>

            {filtered.length === 0 && (
                <p className="border-line/60 rounded-3xl border border-dashed bg-card p-8 text-muted-foreground">
                    {products.length === 0
                        ? 'The shop has not added any products yet.'
                        : 'No product matches that. Clear the search or pick All.'}
                </p>
            )}

            <ul className="grid grid-cols-1 gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((product) => (
                    <ProductCard
                        key={product.id}
                        product={product}
                        canOrder={role !== 'tailor'}
                        live={liveId === product.id}
                        onLive={(on) => wake(product.id, on)}
                    />
                ))}
            </ul>
        </div>
    );
}
