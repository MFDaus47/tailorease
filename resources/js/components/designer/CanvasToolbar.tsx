import {
    Grid3x3,
    Magnet,
    Maximize2,
    Minus,
    Plus,
    Ruler,
    Scissors,
} from 'lucide-react';
import type { PanelId } from '../../lib/garment-template';

interface CanvasToolbarProps {
    views: { id: PanelId; label: string }[];
    activeView: PanelId;
    counts: Partial<Record<PanelId, number>>;
    zoom: number;
    showGrid: boolean;
    snapEnabled: boolean;
    showGuides: boolean;
    showCutPreview: boolean;
    onViewChange: (view: PanelId) => void;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onFit: () => void;
    onToggleGrid: () => void;
    onToggleSnap: () => void;
    onToggleGuides: () => void;
    onToggleCutPreview: () => void;
}

function Toggle({
    on,
    label,
    title,
    onClick,
    children,
}: {
    on: boolean;
    label: string;
    title: string;
    onClick: () => void;
    children: React.ReactNode;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            title={title}
            aria-pressed={on}
            className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition-all ${
                on
                    ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-200'
                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
        >
            {children}
            <span className="hidden xl:inline">{label}</span>
        </button>
    );
}

/** The strip above the canvas: which pattern piece you are on, and how you are looking at it. */
export default function CanvasToolbar({
    views,
    activeView,
    counts,
    zoom,
    showGrid,
    snapEnabled,
    showGuides,
    showCutPreview,
    onViewChange,
    onZoomIn,
    onZoomOut,
    onFit,
    onToggleGrid,
    onToggleSnap,
    onToggleGuides,
    onToggleCutPreview,
}: CanvasToolbarProps) {
    return (
        <div
            className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-950/90 px-3 py-1.5"
            role="toolbar"
            aria-label="Canvas"
        >
            <div
                className="flex min-w-0 items-center gap-1 overflow-x-auto"
                role="tablist"
                aria-label="Pattern pieces"
            >
                {views.map((view) => {
                    const active = view.id === activeView;
                    const count = counts[view.id] ?? 0;

                    return (
                        <button
                            key={view.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => onViewChange(view.id)}
                            className={`flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold transition-all ${
                                active
                                    ? 'bg-indigo-600 text-white shadow-sm'
                                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                            }`}
                        >
                            {view.label}
                            {count > 0 && (
                                <span
                                    className={`rounded-full px-1.5 text-[10px] leading-4 ${active ? 'bg-white/25 text-white' : 'bg-slate-800 text-slate-300'}`}
                                >
                                    {count}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
                <Toggle
                    on={showGuides}
                    label="Zones"
                    title="Placement zones and piece labels"
                    onClick={onToggleGuides}
                >
                    <Ruler size={13} />
                </Toggle>
                <Toggle
                    on={showCutPreview}
                    label="Cut line"
                    title="Dim everything outside the cut line"
                    onClick={onToggleCutPreview}
                >
                    <Scissors size={13} />
                </Toggle>
                <Toggle
                    on={showGrid}
                    label="Grid"
                    title="20 mm grid (Ctrl+G)"
                    onClick={onToggleGrid}
                >
                    <Grid3x3 size={13} />
                </Toggle>
                <Toggle
                    on={snapEnabled}
                    label="Snap"
                    title="Snap to the centre line, safe area, and other layers"
                    onClick={onToggleSnap}
                >
                    <Magnet size={13} />
                </Toggle>

                <div
                    className="mx-1 h-5 w-px bg-slate-800"
                    aria-hidden="true"
                />

                <div
                    className="flex items-center rounded-md border border-slate-800 bg-slate-900"
                    role="group"
                    aria-label="Zoom"
                >
                    <button
                        type="button"
                        onClick={onZoomOut}
                        disabled={zoom <= 0.25}
                        title="Zoom out (−)"
                        aria-label="Zoom out"
                        className="px-1.5 py-1 text-slate-400 hover:text-slate-100 disabled:opacity-30"
                    >
                        <Minus size={13} />
                    </button>
                    <button
                        type="button"
                        onClick={onFit}
                        title="Fit to window (Ctrl+0)"
                        className="min-w-[44px] px-1 text-center text-[11px] font-bold text-slate-200 tabular-nums hover:text-white"
                    >
                        {Math.round(zoom * 100)}%
                    </button>
                    <button
                        type="button"
                        onClick={onZoomIn}
                        disabled={zoom >= 6}
                        title="Zoom in (+)"
                        aria-label="Zoom in"
                        className="px-1.5 py-1 text-slate-400 hover:text-slate-100 disabled:opacity-30"
                    >
                        <Plus size={13} />
                    </button>
                    <button
                        type="button"
                        onClick={onFit}
                        title="Fit to window (Ctrl+0)"
                        aria-label="Fit to window"
                        className="border-l border-slate-800 px-1.5 py-1 text-slate-400 hover:text-slate-100"
                    >
                        <Maximize2 size={13} />
                    </button>
                </div>
            </div>
        </div>
    );
}
