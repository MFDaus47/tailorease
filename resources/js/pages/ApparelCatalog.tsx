import { router } from '@inertiajs/react';
import { Search, Star } from 'lucide-react';
import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { formatRM } from '@/lib/money';
type CatalogProduct = {
    id: string;
    name: string;
    category: string;
    image: string;
    description: string;
    basePrice: number;
    rating: number;
    available: boolean;
};

export default function ApparelCatalog({
    products = [],
}: {
    products?: CatalogProduct[];
}) {
    const [search, setSearch] = useState('');
    const categoryNames = [
        'All',
        ...Array.from(new Set(products.map((product) => product.category))),
    ];
    const [selectedCategory, setSelectedCategory] = useState('All');

    const filtered = products.filter(
        (p) =>
            (selectedCategory === 'All' || p.category === selectedCategory) &&
            (search === '' ||
                p.name.toLowerCase().includes(search.toLowerCase())),
    );

    return (
        <div className="space-y-5">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-bold text-foreground">
                        Apparel Catalog
                    </h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        Choose from our curated collection of custom apparel.
                    </p>
                </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3">
                <div className="relative max-w-xs min-w-48 flex-1">
                    <Search
                        size={14}
                        className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search products..."
                        className="w-full rounded-lg border border-border bg-card py-2 pr-4 pl-9 text-sm transition-all focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                    />
                </div>
                <div className="flex items-center gap-1.5 rounded-lg border border-border bg-card p-1">
                    {categoryNames.map((categoryName) => (
                        <button
                            key={categoryName}
                            onClick={() => setSelectedCategory(categoryName)}
                            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-all ${selectedCategory === categoryName ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                            {categoryName}
                        </button>
                    ))}
                </div>
            </div>

            {/* Product Grid */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((product) => (
                    <Card
                        key={product.id}
                        className="group cursor-pointer overflow-hidden transition-all hover:border-indigo-200 hover:shadow-md"
                    >
                        <div className="relative overflow-hidden">
                            <img
                                src={product.image}
                                alt={product.name}
                                className="h-90 w-full bg-slate-100 object-top transition-transform duration-300 group-hover:scale-105"
                            />
                            {!product.available && (
                                <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                                    <span className="rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-700">
                                        Currently Unavailable
                                    </span>
                                </div>
                            )}
                            <span className="absolute top-3 left-3 rounded-full border border-white/50 bg-white/90 px-2.5 py-1 text-xs font-medium text-slate-600 backdrop-blur-sm">
                                {product.category}
                            </span>
                        </div>
                        <div className="p-4">
                            <div className="mb-1 flex items-start justify-between">
                                <h3 className="text-sm leading-tight font-semibold text-foreground">
                                    {product.name}
                                </h3>
                                <div className="ml-2 flex flex-shrink-0 items-center gap-1 text-amber-500">
                                    <Star size={12} fill="currentColor" />
                                    <span className="text-xs font-medium text-muted-foreground">
                                        {product.rating}
                                    </span>
                                </div>
                            </div>
                            <p className="mb-3 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                                {product.description}
                            </p>
                            <div className="flex items-center justify-between">
                                <div>
                                    <span className="text-lg font-bold text-foreground">
                                        {formatRM(product.basePrice)}
                                    </span>
                                    <span className="ml-1 text-xs text-muted-foreground">
                                        base price
                                    </span>
                                </div>
                                <button
                                    disabled={!product.available}
                                    onClick={() =>
                                        router.visit(
                                            `/order-form?product=${product.id}`,
                                        )
                                    }
                                    className="rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    Order Now
                                </button>
                            </div>
                        </div>
                    </Card>
                ))}
            </div>
        </div>
    );
}
