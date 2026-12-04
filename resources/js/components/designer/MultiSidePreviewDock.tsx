import type { PanelId } from '../../lib/garment-template';
import { PANEL_VIEWS } from '../../lib/production-doc';
import type { ShirtView, ViewMode } from '../../types/designer';

interface MultiSidePreviewDockProps {
    activeView: ShirtView;
    views?: { id: PanelId; label: string }[];
    viewMode: ViewMode;
    shirtColor: string;
    panelPreviews?: Partial<Record<PanelId, string>>;
    counts?: Partial<Record<PanelId, number>>;
    onViewChange: (view: ShirtView) => void;
    onViewModeChange: (mode: ViewMode) => void;
}

/** Live thumbnails of every piece. Picking one keeps the split view; from full 3D it opens the split. */
export default function MultiSidePreviewDock({
    activeView,
    views = PANEL_VIEWS,
    viewMode,
    shirtColor,
    panelPreviews,
    counts,
    onViewChange,
    onViewModeChange,
}: MultiSidePreviewDockProps) {
    return (
        <div className="multi-side-dock mx-auto my-2 flex max-w-[calc(100%-1rem)] shrink-0 items-center gap-2 overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/90 p-1.5 shadow-2xl backdrop-blur-xl">
            {views.map((panel) => {
                const active = viewMode !== '3d' && activeView === panel.id;
                const count = counts?.[panel.id] ?? 0;

                return (
                    <button
                        key={panel.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                            if (viewMode === '3d') {
                                onViewModeChange('split');
                            }

                            onViewChange(panel.id);
                        }}
                        className={`relative flex flex-col items-center rounded-xl border p-1.5 transition-all ${
                            active
                                ? 'scale-105 border-indigo-500 bg-indigo-500/10 shadow-lg shadow-indigo-500/20'
                                : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        }`}
                    >
                        <div className="relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
                            {panelPreviews?.[panel.id] ? (
                                <img
                                    src={panelPreviews[panel.id]}
                                    alt=""
                                    className="absolute inset-0 h-full w-full object-contain"
                                />
                            ) : (
                                <span
                                    className="h-8 w-8 rounded-t-full border border-slate-600/50 shadow-inner"
                                    style={{ background: shirtColor }}
                                />
                            )}
                        </div>
                        {count > 0 && (
                            <span className="absolute -top-1 -right-1 min-w-[16px] rounded-full bg-indigo-500 px-1 text-center text-[9px] leading-4 font-bold text-white">
                                {count}
                            </span>
                        )}
                        <span className="mt-1 text-[10px] font-bold whitespace-nowrap text-slate-300">
                            {panel.label}
                        </span>
                    </button>
                );
            })}

            <div className="mx-1 my-auto h-10 w-px bg-slate-800" />

            <button
                type="button"
                aria-pressed={viewMode === 'split'}
                onClick={() => onViewModeChange('split')}
                className={`flex flex-col items-center rounded-xl border p-1.5 transition-all ${
                    viewMode === 'split'
                        ? 'scale-105 border-indigo-500 bg-indigo-500/10 shadow-lg shadow-indigo-500/20'
                        : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                }`}
            >
                <div className="relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg border border-indigo-800/40 bg-indigo-950/40">
                    <span className="text-xl">🌓</span>
                </div>
                <span className="mt-1 text-[10px] font-bold text-indigo-300">
                    Split 3D
                </span>
            </button>

            <button
                type="button"
                aria-pressed={viewMode === '3d'}
                onClick={() => onViewModeChange('3d')}
                className={`flex flex-col items-center rounded-xl border p-1.5 transition-all ${
                    viewMode === '3d'
                        ? 'scale-105 border-indigo-500 bg-indigo-500/10 shadow-lg shadow-indigo-500/20'
                        : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                }`}
            >
                <div className="relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
                    <span className="text-xl">🌍</span>
                </div>
                <span className="mt-1 text-[10px] font-bold text-slate-300">
                    3D Orbit
                </span>
            </button>
        </div>
    );
}
