import type { TextElement } from '../../types/designer';

interface TextEffectsPanelProps {
    element: TextElement;
    onUpdate: (id: string, updates: Partial<TextElement>) => void;
}

const TYPOGRAPHY_PRESETS = [
    {
        name: 'Varsity',
        font: 'Oswald',
        weight: 'bold',
        transform: 'uppercase',
        stroke: '#000000',
        strokeWidth: 1.5,
    },
    {
        name: 'Cyber Neon',
        font: 'Montserrat',
        weight: 'bold',
        fill: '#38bdf8',
        shadowColor: '#38bdf8',
        shadowBlur: 10,
    },
    {
        name: 'Bold Impact',
        font: 'Bebas Neue',
        weight: 'bold',
        transform: 'uppercase',
        letterSpacing: 2,
    },
    {
        name: 'Serif Luxury',
        font: 'Playfair Display',
        fontStyle: 'italic',
        fill: '#fbbf24',
    },
];

export default function TextEffectsPanel({
    element,
    onUpdate,
}: TextEffectsPanelProps) {
    const el = element;

    return (
        <div className="text-effects-panel flex flex-col gap-3">
            {/* ── Preset Typography Styles ── */}
            <div>
                <span className="mb-1.5 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                    Typography Style Presets
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                    {TYPOGRAPHY_PRESETS.map((preset) => (
                        <button
                            key={preset.name}
                            onClick={() =>
                                onUpdate(el.id, {
                                    fontFamily: preset.font,
                                    fontWeight:
                                        (preset.weight as any) || el.fontWeight,
                                    fontStyle:
                                        (preset.fontStyle as any) ||
                                        el.fontStyle,
                                    fill: preset.fill || el.fill,
                                    stroke: preset.stroke || el.stroke,
                                    strokeWidth:
                                        preset.strokeWidth ?? el.strokeWidth,
                                    letterSpacing:
                                        preset.letterSpacing ??
                                        el.letterSpacing,
                                    textTransform:
                                        (preset.transform as any) ||
                                        el.textTransform,
                                })
                            }
                            className="rounded border border-border bg-card px-2.5 py-1.5 text-left text-xs font-semibold text-foreground transition-all hover:border-primary/50 hover:bg-muted"
                        >
                            {preset.name}
                        </button>
                    ))}
                </div>
            </div>

            {/* ── Text Transform & Alignment ── */}
            <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                    Uppercase
                </span>
                <button
                    onClick={() =>
                        // Only the display changes; the typed text keeps its own capitals.
                        onUpdate(el.id, {
                            textTransform:
                                el.textTransform === 'uppercase'
                                    ? 'none'
                                    : 'uppercase',
                        })
                    }
                    className={`rounded px-3 py-1 text-xs font-bold transition-all ${
                        el.textTransform === 'uppercase'
                            ? 'bg-primary text-primary-foreground shadow-sm'
                            : 'border border-border bg-card text-muted-foreground'
                    }`}
                >
                    AA
                </button>
            </div>

            {/* ── Text Stroke ── */}
            <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                        Stroke Outline
                    </span>
                    <div className="flex items-center gap-2">
                        <input
                            type="color"
                            value={el.stroke || '#000000'}
                            onChange={(e) =>
                                onUpdate(el.id, { stroke: e.target.value })
                            }
                            className="h-5 w-5 cursor-pointer rounded border border-border bg-card"
                        />
                        <span className="w-6 text-right text-xs font-semibold text-foreground">
                            {el.strokeWidth || 0} mm
                        </span>
                    </div>
                </div>
                <input
                    type="range"
                    min="0"
                    max="10"
                    step="0.5"
                    value={el.strokeWidth || 0}
                    onChange={(e) =>
                        onUpdate(el.id, {
                            strokeWidth: parseFloat(e.target.value),
                        })
                    }
                    className="w-full cursor-pointer accent-indigo-500"
                />
            </div>

            {/* ── Text Drop Shadow ── */}
            <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                        Drop Shadow Glow
                    </span>
                    <div className="flex items-center gap-2">
                        <input
                            type="color"
                            value={
                                /^#[0-9a-f]{6}$/i.test(el.shadowColor || '')
                                    ? (el.shadowColor as string)
                                    : '#000000'
                            }
                            onChange={(e) =>
                                onUpdate(el.id, { shadowColor: e.target.value })
                            }
                            className="h-5 w-5 cursor-pointer rounded border border-border bg-card"
                        />
                        <span className="w-6 text-right text-xs font-semibold text-foreground">
                            {el.shadowBlur || 0} mm
                        </span>
                    </div>
                </div>
                <input
                    type="range"
                    min="0"
                    max="20"
                    step="1"
                    value={el.shadowBlur || 0}
                    onChange={(e) =>
                        onUpdate(el.id, {
                            shadowBlur: parseInt(e.target.value),
                        })
                    }
                    className="w-full cursor-pointer accent-indigo-500"
                />
            </div>
        </div>
    );
}
