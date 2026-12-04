import { useState } from 'react';

export type LibrarySticker = {
    id: string;
    name: string;
    slug: string;
    category: string;
    tags: string[];
    svg: string;
};

const PRO_TEMPLATES = [
    {
        id: 'esports',
        name: 'Esports Champions',
        desc: 'Bold shield and crown',
        tag: 'HOT',
    },
    {
        id: 'varsity',
        name: 'Varsity Athletic 98',
        desc: 'Arched collegiate lettering',
        tag: 'POPULAR',
    },
    {
        id: 'cyberpunk',
        name: 'Cyber City',
        desc: 'Badge and glow text',
        tag: 'NEW',
    },
    {
        id: 'vintage',
        name: 'Wild Explorer',
        desc: 'Circular target emblem',
        tag: 'CLASSIC',
    },
];

interface AssetLibraryProps {
    stickers: LibrarySticker[];
    onAddSticker: (sticker: { id: string; name: string; svg: string }) => void;
    onLoadTemplate: (templateKey: string) => void;
}

export default function AssetLibrary({
    stickers,
    onAddSticker,
    onLoadTemplate,
}: AssetLibraryProps) {
    const [activeCategory, setActiveCategory] = useState<string>('All');
    const [searchQuery, setSearchQuery] = useState<string>('');

    const categories = [
        'All',
        ...Array.from(new Set(stickers.map((sticker) => sticker.category))),
    ];

    const filteredAssets = stickers.filter((asset) => {
        const matchesCat =
            activeCategory === 'All' || asset.category === activeCategory;
        const matchesQuery =
            searchQuery === '' ||
            asset.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            asset.tags.some((tag) =>
                tag.toLowerCase().includes(searchQuery.toLowerCase()),
            );

        return matchesCat && matchesQuery;
    });

    return (
        <div className="asset-library-wrapper flex flex-col gap-4">
            <div className="relative">
                <input
                    type="text"
                    placeholder="Search graphics..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-2 text-xs text-slate-200 transition-all outline-none placeholder:text-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/30"
                />
            </div>

            <div>
                <span className="mb-2 block text-[10px] font-bold tracking-wider text-indigo-400 uppercase">
                    Templates
                </span>
                <div className="grid grid-cols-2 gap-2">
                    {PRO_TEMPLATES.map((tpl) => (
                        <button
                            key={tpl.id}
                            onClick={() => onLoadTemplate(tpl.id)}
                            className="group flex flex-col items-start rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 text-left transition-all hover:border-indigo-500/50 hover:bg-slate-800/80"
                        >
                            <div className="mb-1 flex w-full items-center justify-between">
                                <span className="rounded border border-indigo-500/30 bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-indigo-300">
                                    {tpl.tag}
                                </span>
                            </div>
                            <span className="text-xs font-bold text-slate-200 transition-colors group-hover:text-indigo-300">
                                {tpl.name}
                            </span>
                            <span className="mt-0.5 line-clamp-1 text-[10px] text-slate-400">
                                {tpl.desc}
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            <div>
                <span className="mb-2 block text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                    Stickers
                </span>
                <div className="flex gap-1 overflow-x-auto pb-2">
                    {categories.map((cat) => (
                        <button
                            key={cat}
                            onClick={() => setActiveCategory(cat)}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-all ${
                                activeCategory === cat
                                    ? 'bg-indigo-600 text-white'
                                    : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            {cat}
                        </button>
                    ))}
                </div>
                <div className="mt-2 grid max-h-56 grid-cols-4 gap-2 overflow-y-auto pr-1">
                    {filteredAssets.map((asset) => (
                        <button
                            key={asset.id}
                            onClick={() => onAddSticker(asset)}
                            title={asset.name}
                            className="flex aspect-square flex-col items-center justify-center rounded-lg border border-slate-800 bg-slate-900/60 p-2 transition-all hover:border-indigo-500/40 hover:bg-slate-800"
                        >
                            <img
                                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(asset.svg)}`}
                                alt={asset.name}
                                className="h-8 w-8 object-contain"
                            />
                            <span className="mt-1 w-full truncate text-center text-[9px] font-medium text-slate-400">
                                {asset.name}
                            </span>
                        </button>
                    ))}
                    {filteredAssets.length === 0 && (
                        <p className="col-span-4 text-[11px] text-slate-500">
                            No stickers in this category.
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}
