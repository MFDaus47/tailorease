import {
    AlignCenter,
    AlignLeft,
    AlignRight,
    Copy,
    Minus,
    Plus,
    SlidersHorizontal,
    Trash2,
    X,
} from 'lucide-react';
import { useState } from 'react';
import { DESIGNER_FONTS } from '../../lib/designer-fonts';
import type { PlacementZone } from '../../lib/placement-zones';
import type { DesignElement } from '../../types/designer';
import { ColourPicker } from './ui';

interface LayerSheetProps {
    element: DesignElement;
    zones: PlacementZone[];
    onLive: (id: string, attrs: Partial<DesignElement>) => void;
    /** Name the `control` for a colour picker, so one drag is one undo. */
    onCommit: (
        id: string,
        attrs: Partial<DesignElement>,
        control?: string,
    ) => void;
    onDuplicate: (id: string) => void;
    onDelete: (id: string) => void;
    onClose: () => void;
    onPlaceInZone: (id: string, zone: PlacementZone) => void;
    onHoverZone: (zoneId: string | null) => void;
    onFineTune: () => void;
    fineTuneOpen: boolean;
}

const btn =
    'inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-border bg-secondary px-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-foreground/10';

/** The few things you change on a layer. Everything else is one tap away under Fine-tune. */
export default function LayerSheet({
    element,
    zones,
    onLive,
    onCommit,
    onDuplicate,
    onDelete,
    onClose,
    onPlaceInZone,
    onHoverZone,
    onFineTune,
    fineTuneOpen,
}: LayerSheetProps) {
    const [colourOpen, setColourOpen] = useState(false);
    // On a phone the sheet would hide the shirt, so text opens with just its words and a More button.
    const [more, setMore] = useState(
        () =>
            element.type !== 'text' ||
            window.matchMedia('(min-width: 768px)').matches,
    );
    const text = element.type === 'text' ? element : null;
    const shape = element.type === 'shape' ? element : null;
    const colour = text?.fill ?? shape?.fill ?? null;

    const resize = (factor: number) => {
        const width = element.width * factor;
        const height = element.height * factor;

        onCommit(element.id, {
            width,
            height,
            x: element.x - (width - element.width) / 2,
            y: element.y - (height - element.height) / 2,
        });
    };

    return (
        <section
            aria-label="Edit layer"
            className={`pointer-events-auto absolute inset-x-2 bottom-2 z-20 mx-auto flex max-h-[70%] max-w-xl flex-col gap-3 overflow-y-auto rounded-2xl border border-border bg-card p-3 shadow-2xl md:inset-x-auto md:top-3 md:right-3 md:bottom-auto md:mx-0 md:max-h-[calc(100%-1.5rem)] md:w-80 ${fineTuneOpen ? 'hidden' : ''}`}
        >
            <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-bold text-foreground">
                    {text ? 'Edit text' : `Edit ${element.name.toLowerCase()}`}
                </p>
                {text && (
                    <button
                        type="button"
                        aria-expanded={more}
                        onClick={() => setMore((value) => !value)}
                        className="ml-auto rounded-md px-2 py-1 text-xs font-semibold text-primary hover:bg-foreground/10 md:hidden"
                    >
                        {more ? 'Less' : 'More'}
                    </button>
                )}
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Done editing"
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                >
                    <X size={16} aria-hidden="true" />
                </button>
            </div>

            {text && (
                <>
                    <input
                        aria-label="Text"
                        value={text.text}
                        maxLength={80}
                        onChange={(event) =>
                            onLive(element.id, { text: event.target.value })
                        }
                        onBlur={(event) =>
                            onCommit(element.id, { text: event.target.value })
                        }
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
                    />
                    <div
                        className={`flex-wrap items-center gap-2 ${more ? 'flex' : 'hidden'}`}
                    >
                        <select
                            aria-label="Font"
                            value={text.fontFamily}
                            onChange={(event) =>
                                onCommit(element.id, {
                                    fontFamily: event.target.value,
                                })
                            }
                            className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
                        >
                            {DESIGNER_FONTS.map((family) => (
                                <option key={family} value={family}>
                                    {family}
                                </option>
                            ))}
                        </select>
                        <div
                            className="flex gap-1"
                            role="group"
                            aria-label="Alignment"
                        >
                            {(
                                [
                                    ['left', AlignLeft],
                                    ['center', AlignCenter],
                                    ['right', AlignRight],
                                ] as const
                            ).map(([align, Icon]) => (
                                <button
                                    key={align}
                                    type="button"
                                    aria-label={`Align ${align}`}
                                    aria-pressed={text.align === align}
                                    onClick={() =>
                                        onCommit(element.id, { align })
                                    }
                                    className={`${btn} w-9 ${text.align === align ? 'border-primary bg-primary text-primary-foreground' : ''}`}
                                >
                                    <Icon size={15} aria-hidden="true" />
                                </button>
                            ))}
                        </div>
                    </div>
                    <label className="flex items-center gap-3 text-xs font-medium text-muted-foreground">
                        Size
                        <input
                            type="range"
                            min={4}
                            max={140}
                            step={1}
                            value={Math.round(text.fontSize)}
                            onChange={(event) =>
                                onLive(element.id, {
                                    fontSize: Number(event.target.value),
                                })
                            }
                            onPointerUp={(event) =>
                                onCommit(element.id, {
                                    fontSize: Number(event.currentTarget.value),
                                })
                            }
                            onKeyUp={(event) =>
                                onCommit(element.id, {
                                    fontSize: Number(event.currentTarget.value),
                                })
                            }
                            className="flex-1 accent-primary"
                        />
                    </label>
                </>
            )}

            {!text && (
                <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                        Size
                    </span>
                    <button
                        type="button"
                        className={`${btn} w-9`}
                        aria-label="Smaller"
                        onClick={() => resize(0.9)}
                    >
                        <Minus size={15} aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className={`${btn} w-9`}
                        aria-label="Bigger"
                        onClick={() => resize(1.1)}
                    >
                        <Plus size={15} aria-hidden="true" />
                    </button>
                </div>
            )}

            {colour !== null && (
                <div className={`flex-col gap-2 ${more ? 'flex' : 'hidden'}`}>
                    <button
                        type="button"
                        onClick={() => setColourOpen((open) => !open)}
                        aria-expanded={colourOpen}
                        className={`${btn} w-fit`}
                    >
                        <span
                            aria-hidden="true"
                            className="h-4 w-4 rounded-full border border-foreground/30"
                            style={{ background: colour }}
                        />
                        Colour
                    </button>
                    {colourOpen && (
                        <ColourPicker
                            value={colour}
                            onChange={(hex) =>
                                onCommit(
                                    element.id,
                                    { fill: hex } as Partial<DesignElement>,
                                    'fill',
                                )
                            }
                        />
                    )}
                </div>
            )}

            {zones.length > 0 && (
                <div
                    className={`flex-wrap items-center gap-1.5 ${more ? 'flex' : 'hidden'}`}
                >
                    <span className="text-xs font-medium text-muted-foreground">
                        Place
                    </span>
                    {zones.slice(0, 5).map((zone) => (
                        <button
                            key={zone.id}
                            type="button"
                            onClick={() => onPlaceInZone(element.id, zone)}
                            onMouseEnter={() => onHoverZone(zone.id)}
                            onMouseLeave={() => onHoverZone(null)}
                            onFocus={() => onHoverZone(zone.id)}
                            onBlur={() => onHoverZone(null)}
                            className="rounded-full border border-border bg-secondary px-2.5 py-1 text-xs font-medium text-foreground hover:bg-foreground/10"
                        >
                            {zone.label}
                        </button>
                    ))}
                </div>
            )}

            <div
                className={`flex-wrap gap-2 border-t border-border pt-3 ${more ? 'flex' : 'hidden'}`}
            >
                <button
                    type="button"
                    className={btn}
                    onClick={() => onDuplicate(element.id)}
                >
                    <Copy size={14} aria-hidden="true" /> Duplicate
                </button>
                <button
                    type="button"
                    className={`${btn} text-late`}
                    onClick={() => onDelete(element.id)}
                >
                    <Trash2 size={14} aria-hidden="true" /> Delete
                </button>
                <button
                    type="button"
                    className={`${btn} ml-auto ${fineTuneOpen ? 'border-primary' : ''}`}
                    aria-expanded={fineTuneOpen}
                    onClick={onFineTune}
                >
                    <SlidersHorizontal size={14} aria-hidden="true" /> Fine-tune
                </button>
            </div>
        </section>
    );
}
