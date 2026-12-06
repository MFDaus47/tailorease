import { useState } from 'react';

export type LibrarySticker = {
    id: string;
    name: string;
    slug: string;
    category: string;
    tags: string[];
    svg: string;
};

interface AssetLibraryProps {
    stickers: LibrarySticker[];
    onAddSticker: (sticker: { id: string; name: string; svg: string }) => void;
}

/** The sticker shelf: search, a row of categories, and a grid. */
export default function AssetLibrary({
    stickers,
    onAddSticker,
}: AssetLibraryProps) {
    const [activeCategory, setActiveCategory] = useState<string>('All');
    const [searchQuery, setSearchQuery] = useState<string>('');

    const categories = [
        'All',
        ...Array.from(new Set(stickers.map((sticker) => sticker.category))),
    ];

    const query = searchQuery.trim().toLowerCase();
    const filteredAssets = stickers.filter((asset) => {
        const matchesCat =
            activeCategory === 'All' || asset.category === activeCategory;
        const matchesQuery =
            query === '' ||
            asset.name.toLowerCase().includes(query) ||
            asset.tags.some((tag) => tag.toLowerCase().includes(query));

        return matchesCat && matchesQuery;
    });

    return (
        <div className="asset-library-wrapper flex flex-col gap-3">
            <input
                type="search"
                aria-label="Search stickers"
                placeholder="Search stickers"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/25"
            />

            <div className="flex gap-1 overflow-x-auto pb-1">
                {categories.map((cat) => (
                    <button
                        key={cat}
                        type="button"
                        aria-pressed={activeCategory === cat}
                        onClick={() => setActiveCategory(cat)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                            activeCategory === cat
                                ? 'bg-primary text-primary-foreground'
                                : 'border border-border bg-secondary text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        {cat}
                    </button>
                ))}
            </div>

            <div className="grid grid-cols-4 gap-2">
                {filteredAssets.map((asset) => (
                    <button
                        key={asset.id}
                        type="button"
                        onClick={() => onAddSticker(asset)}
                        title={asset.name}
                        className="flex aspect-square flex-col items-center justify-center rounded-lg border border-border bg-secondary p-2 transition-colors hover:border-primary/60 hover:bg-foreground/10"
                    >
                        <img
                            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(asset.svg)}`}
                            alt={asset.name}
                            className="h-8 w-8 object-contain"
                        />
                        <span className="mt-1 w-full truncate text-center text-[9px] font-medium text-muted-foreground">
                            {asset.name}
                        </span>
                    </button>
                ))}
                {filteredAssets.length === 0 && (
                    <p className="col-span-4 text-xs text-muted-foreground">
                        No stickers match. Try another word or category.
                    </p>
                )}
            </div>
        </div>
    );
}
