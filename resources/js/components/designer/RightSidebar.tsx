import {
    AlignCenter,
    AlignLeft,
    AlignRight,
    Bold,
    Copy,
    Eye,
    EyeOff,
    FlipHorizontal2,
    Image,
    Italic,
    Lock,
    LockOpen,
    Paintbrush,
    Palette,
    Scissors,
    Underline,
    X,
} from 'lucide-react';
import { useState } from 'react';
import type { Rgb } from '../../lib/cut-out';
import { DESIGNER_FONTS } from '../../lib/designer-fonts';
import type { PanelId } from '../../lib/garment-template';
import { HEX } from '../../lib/part-colors';
import type { PlacementZone } from '../../lib/placement-zones';
import type {
    DesignElement,
    TextElement,
    ImageElement,
    ShapeElement,
    LineElement,
} from '../../types/designer';
import {
    removeBackground,
    applyVintageDistress,
} from '../../utils/ImageFilterUtils';
import AlignmentToolbar from './AlignmentToolbar';
import TextEffectsPanel from './TextEffectsPanel';

const FONTS = DESIGNER_FONTS;

interface RightSidebarProps {
    elements: DesignElement[];
    selectedElement: DesignElement | null;
    selectedId: string | null;
    showLayers: boolean;
    onClose: () => void;
    onUpdate: (id: string, attrs: Partial<DesignElement>) => void;
    /** Changes text that cannot be read on the shirt. */
    onRecolour: () => void;
    /** Tells the person how a change to a picture went. */
    onSay: (message: string, type: 'success' | 'error' | 'info') => void;
    onDelete: (id: string) => void;
    onDuplicate: (id: string) => void;
    onBringForward: (id: string) => void;
    onSendBackward: (id: string) => void;
    onBringToFront?: (id: string) => void;
    onSendToBack?: (id: string) => void;
    onFlipH?: (id: string) => void;
    onFlipV?: (id: string) => void;
    onAlign?: (
        id: string,
        alignment: 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom',
    ) => void;
    onToggleLock?: (id: string) => void;
    onToggleVisibility?: (id: string) => void;
    onRename?: (id: string, name: string) => void;
    onSelect: (id: string | null) => void;
    /** The piece being edited, every piece the garment has, and the zones that suit the current one. */
    activeView?: PanelId;
    panels?: { id: PanelId; label: string }[];
    zones?: PlacementZone[];
    onCopyToPanel?: (id: string, panel: PanelId, mirror?: boolean) => void;
    onPlaceInZone?: (id: string, zone: PlacementZone) => void;
    onHoverZone?: (zoneId: string | null) => void;
}

function PropRow({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="prop-row">
            <span className="prop-label">{label}</span>
            <div className="prop-control">{children}</div>
        </div>
    );
}

function NumInput({
    value,
    onChange,
    min,
    max,
    step = 1,
    suffix,
}: {
    value: number;
    onChange: (v: number) => void;
    min?: number;
    max?: number;
    step?: number;
    suffix?: string;
}) {
    const [typed, setTyped] = useState<string | null>(null);

    return (
        <div className="num-input-wrap">
            <input
                type="number"
                className="prop-num-input"
                value={typed ?? Math.round(value * 100) / 100}
                min={min}
                max={max}
                step={step}
                onChange={(e) => {
                    const next = parseFloat(e.target.value);
                    setTyped(e.target.value);

                    // An emptied or half-typed box waits for the rest. Taken as 0 it would flatten the picture for good.
                    if (
                        next >= (min ?? -Infinity) &&
                        next <= (max ?? Infinity)
                    ) {
                        onChange(next);
                    }
                }}
                onBlur={() => setTyped(null)}
            />
            {suffix && <span className="prop-suffix">{suffix}</span>}
        </div>
    );
}

/** A colour typed as a hex code. Only a whole code is used, so a half-typed one never reaches the print. */
function HexInput({
    label,
    value,
    onChange,
}: {
    label: string;
    value: string;
    onChange: (hex: string) => void;
}) {
    const [typed, setTyped] = useState<string | null>(null);

    return (
        <input
            type="text"
            aria-label={label}
            className="prop-hex-input"
            value={typed ?? value}
            maxLength={7}
            onChange={(e) => {
                setTyped(e.target.value);

                if (HEX.test(e.target.value)) {
                    onChange(e.target.value.toLowerCase());
                }
            }}
            onBlur={() => setTyped(null)}
        />
    );
}

export default function RightSidebar({
    elements,
    selectedElement,
    selectedId,
    showLayers,
    onClose,
    onUpdate,
    onRecolour,
    onSay,
    onDelete,
    onDuplicate,
    onBringForward,
    onSendBackward,
    onBringToFront,
    onSendToBack,
    onFlipH,
    onFlipV,
    onAlign,
    onToggleLock,
    onToggleVisibility,
    onRename,
    onSelect,
    activeView,
    panels = [],
    zones = [],
    onCopyToPanel,
    onPlaceInZone,
    onHoverZone,
}: RightSidebarProps) {
    const el = selectedElement;
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editName, setEditName] = useState('');
    const [isProcessingImage, setIsProcessingImage] = useState(false);
    const [cleared, setCleared] = useState<{ src: string; colour: Rgb } | null>(
        null,
    );
    // The same colour inside the logo goes only when it is asked for, with a second press.
    const inside =
        el?.type === 'image' && el.src === cleared?.src
            ? cleared.colour
            : undefined;

    const startRename = (layer: DesignElement) => {
        setEditingId(layer.id);
        setEditName(layer.name);
    };

    const saveRename = (id: string) => {
        if (editName.trim() && onRename) {
            onRename(id, editName.trim());
        }

        setEditingId(null);
    };

    const handleRemoveBg = async () => {
        if (el?.type !== 'image') {
            return;
        }

        setIsProcessingImage(true);

        try {
            const cut = await removeBackground(el.src, inside);

            if (cut === 'clear') {
                onSay('This picture already has no background.', 'info');
            } else if (cut === 'busy') {
                onSay(
                    'There is no plain background to remove here. It works best on a logo with one colour around it.',
                    'info',
                );
            } else {
                onUpdate(el.id, { src: cut.src });
                setCleared(inside ? null : cut);
                onSay(
                    inside
                        ? 'That colour is gone from inside the logo too.'
                        : 'Background removed. To clear the same colour inside the logo, press again.',
                    'success',
                );
            }
        } catch {
            onSay(
                'That picture could not be changed. Try another one.',
                'error',
            );
        } finally {
            setIsProcessingImage(false);
        }
    };

    const handleVintageDistress = async () => {
        if (el && el.type === 'image') {
            setIsProcessingImage(true);

            try {
                const distressedSrc = await applyVintageDistress(
                    (el as ImageElement).src,
                );
                onUpdate(el.id, { src: distressedSrc } as any);
            } catch (err) {
                console.error('Vintage filter error', err);
            } finally {
                setIsProcessingImage(false);
            }
        }
    };

    // ── Full Expanded Sidebar ──
    return (
        <aside
            className="absolute inset-x-0 bottom-0 z-20 flex max-h-[50%] w-auto flex-col overflow-x-hidden overflow-y-auto rounded-t-2xl border-t border-border bg-background shadow-2xl md:static md:inset-auto md:z-auto md:order-2 md:h-full md:max-h-none md:w-72 md:flex-shrink-0 md:rounded-none md:border-t-0 md:border-l md:shadow-none"
            aria-label={el ? 'Properties' : 'Layers'}
        >
            <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
                <p className="sidebar-label min-w-0 flex-1 truncate">
                    {el
                        ? `Properties — ${el.name}`
                        : `Layers (${elements.length})`}
                </p>
                {elements.some((item) => item.type === 'text') && (
                    <button
                        type="button"
                        onClick={onRecolour}
                        className="shrink-0 rounded border border-primary/30 bg-primary/20 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-brass transition-all hover:bg-primary/30"
                        title="Change text that is hard to read on this shirt"
                    >
                        <Palette
                            size="1em"
                            className="mr-1 inline"
                            aria-hidden="true"
                        />
                        Fix text colours
                    </button>
                )}
                <button
                    onClick={onClose}
                    aria-label="Close panel"
                    className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                    <X size={14} aria-hidden="true" />
                </button>
            </div>

            {el && (
                <section className="sidebar-section">
                    {
                        <div
                            className="sidebar-section-content"
                            style={{ paddingTop: 0 }}
                        >
                            {/* Quick Alignment Toolbar */}
                            {onAlign && onFlipH && onFlipV && (
                                <AlignmentToolbar
                                    elementId={el.id}
                                    onAlign={onAlign}
                                    onFlipH={onFlipH}
                                    onFlipV={onFlipV}
                                />
                            )}

                            {/* Placement zones for this piece */}
                            {onPlaceInZone && zones.length > 0 && (
                                <div className="mt-2">
                                    <span
                                        className="sidebar-sublabel"
                                        style={{
                                            display: 'block',
                                            marginBottom: '6px',
                                        }}
                                    >
                                        Place in zone
                                    </span>
                                    <div className="flex flex-wrap gap-1">
                                        {zones.map((zone) => (
                                            <button
                                                key={zone.id}
                                                type="button"
                                                onClick={() =>
                                                    onPlaceInZone(el.id, zone)
                                                }
                                                onMouseEnter={() =>
                                                    onHoverZone?.(zone.id)
                                                }
                                                onMouseLeave={() =>
                                                    onHoverZone?.(null)
                                                }
                                                onFocus={() =>
                                                    onHoverZone?.(zone.id)
                                                }
                                                onBlur={() =>
                                                    onHoverZone?.(null)
                                                }
                                                title={`${zone.width} × ${zone.height} mm`}
                                                className="rounded-md border border-border bg-card px-2 py-1 text-[10px] font-semibold text-foreground transition-all hover:border-teal-500/60 hover:text-teal-200"
                                            >
                                                {zone.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Reuse on another piece */}
                            {onCopyToPanel && panels.length > 1 && (
                                <div className="mt-2">
                                    <span
                                        className="sidebar-sublabel"
                                        style={{
                                            display: 'block',
                                            marginBottom: '6px',
                                        }}
                                    >
                                        Copy to piece
                                    </span>
                                    <div className="flex flex-wrap gap-1">
                                        {panels
                                            .filter(
                                                (panel) =>
                                                    panel.id !==
                                                    (el.panel ?? activeView),
                                            )
                                            .map((panel) => {
                                                const sleeves =
                                                    (
                                                        el.panel ?? activeView
                                                    )?.startsWith('sleeve') &&
                                                    panel.id.startsWith(
                                                        'sleeve',
                                                    );

                                                return (
                                                    <button
                                                        key={panel.id}
                                                        type="button"
                                                        onClick={() =>
                                                            onCopyToPanel(
                                                                el.id,
                                                                panel.id,
                                                                Boolean(
                                                                    sleeves,
                                                                ),
                                                            )
                                                        }
                                                        title={
                                                            sleeves
                                                                ? `Copy to the ${panel.label.toLowerCase()}, position mirrored`
                                                                : `Copy to the ${panel.label.toLowerCase()}`
                                                        }
                                                        className="flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[10px] font-semibold text-foreground transition-all hover:border-primary/60 hover:text-brass"
                                                    >
                                                        {sleeves ? (
                                                            <FlipHorizontal2
                                                                size={11}
                                                            />
                                                        ) : (
                                                            <Copy size={11} />
                                                        )}
                                                        {panel.label}
                                                    </button>
                                                );
                                            })}
                                    </div>
                                </div>
                            )}

                            {/* Image Pro Processing Tools */}
                            {el.type === 'image' && (
                                <div className="my-2 flex flex-col gap-2 rounded-lg border border-border bg-card p-2">
                                    <span className="text-xs font-semibold text-foreground">
                                        Picture
                                    </span>
                                    <div className="grid gap-1.5">
                                        <button
                                            type="button"
                                            onClick={handleRemoveBg}
                                            disabled={isProcessingImage}
                                            className="flex min-h-9 items-center justify-center gap-1.5 rounded border border-border bg-muted px-2 text-xs font-semibold text-foreground transition-colors hover:bg-secondary disabled:opacity-50 pointer-coarse:min-h-11"
                                        >
                                            <Scissors
                                                size="1em"
                                                aria-hidden="true"
                                            />
                                            {isProcessingImage
                                                ? 'Working on it…'
                                                : inside
                                                  ? 'Clear it inside the logo too'
                                                  : 'Remove background'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleVintageDistress}
                                            disabled={isProcessingImage}
                                            className="flex min-h-9 items-center justify-center gap-1.5 rounded border border-border bg-muted px-2 text-xs font-semibold text-foreground transition-colors hover:bg-secondary disabled:opacity-50 pointer-coarse:min-h-11"
                                        >
                                            <Paintbrush
                                                size="1em"
                                                aria-hidden="true"
                                            />
                                            Vintage wash
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Transform Controls */}
                            <div style={{ marginTop: '8px' }}>
                                <span
                                    className="sidebar-sublabel"
                                    style={{
                                        display: 'block',
                                        marginBottom: '6px',
                                    }}
                                >
                                    Transform
                                </span>
                                <PropRow label="X">
                                    <NumInput
                                        value={el.x}
                                        onChange={(v) =>
                                            onUpdate(el.id, { x: v } as any)
                                        }
                                        suffix="mm"
                                    />
                                </PropRow>
                                <PropRow label="Y">
                                    <NumInput
                                        value={el.y}
                                        onChange={(v) =>
                                            onUpdate(el.id, { y: v } as any)
                                        }
                                        suffix="mm"
                                    />
                                </PropRow>
                                <PropRow label="Width">
                                    <NumInput
                                        value={el.width}
                                        min={2}
                                        onChange={(v) =>
                                            onUpdate(
                                                el.id,
                                                (el.type === 'image' ||
                                                    el.type === 'sticker') &&
                                                    el.width > 0
                                                    ? {
                                                          width: v,
                                                          height:
                                                              (v * el.height) /
                                                              el.width,
                                                      }
                                                    : { width: v },
                                            )
                                        }
                                        suffix="mm"
                                    />
                                </PropRow>

                                {el.type !== 'text' && el.type !== 'line' && (
                                    <PropRow label="Height">
                                        <NumInput
                                            value={el.height}
                                            min={2}
                                            onChange={(v) =>
                                                onUpdate(
                                                    el.id,
                                                    (el.type === 'image' ||
                                                        el.type ===
                                                            'sticker') &&
                                                        el.height > 0
                                                        ? {
                                                              height: v,
                                                              width:
                                                                  (v *
                                                                      el.width) /
                                                                  el.height,
                                                          }
                                                        : { height: v },
                                                )
                                            }
                                            suffix="mm"
                                        />
                                    </PropRow>
                                )}

                                <PropRow label="Rotation">
                                    <NumInput
                                        value={el.rotation}
                                        min={-360}
                                        max={360}
                                        onChange={(v) =>
                                            onUpdate(el.id, {
                                                rotation: v,
                                            } as any)
                                        }
                                        suffix="°"
                                    />
                                </PropRow>

                                <PropRow label="Opacity">
                                    <div
                                        className="prop-slider-row"
                                        style={{ width: '100%' }}
                                    >
                                        <input
                                            type="range"
                                            className="prop-slider"
                                            min="0"
                                            max="1"
                                            step="0.05"
                                            value={el.opacity}
                                            onChange={(e) =>
                                                onUpdate(el.id, {
                                                    opacity: parseFloat(
                                                        e.target.value,
                                                    ),
                                                } as any)
                                            }
                                        />
                                        <span className="prop-slider-value">
                                            {Math.round(el.opacity * 100)}%
                                        </span>
                                    </div>
                                </PropRow>
                            </div>

                            <div className="prop-divider" />

                            {/* Text Properties & FX */}
                            {el.type === 'text' &&
                                (() => {
                                    const t = el as TextElement;

                                    return (
                                        <>
                                            <span
                                                className="sidebar-sublabel"
                                                style={{
                                                    display: 'block',
                                                    marginBottom: '6px',
                                                }}
                                            >
                                                Typography
                                            </span>
                                            <PropRow label="Text">
                                                <textarea
                                                    className="prop-textarea"
                                                    value={t.text}
                                                    rows={2}
                                                    onChange={(e) =>
                                                        onUpdate(el.id, {
                                                            text: e.target
                                                                .value,
                                                        } as any)
                                                    }
                                                />
                                            </PropRow>
                                            <PropRow label="Font">
                                                <select
                                                    className="prop-select"
                                                    value={t.fontFamily}
                                                    onChange={(e) =>
                                                        onUpdate(el.id, {
                                                            fontFamily:
                                                                e.target.value,
                                                        } as any)
                                                    }
                                                >
                                                    {FONTS.map((f) => (
                                                        <option
                                                            key={f}
                                                            value={f}
                                                        >
                                                            {f}
                                                        </option>
                                                    ))}
                                                </select>
                                            </PropRow>
                                            <PropRow label="Size">
                                                <NumInput
                                                    value={t.fontSize}
                                                    min={4}
                                                    max={160}
                                                    onChange={(v) =>
                                                        onUpdate(el.id, {
                                                            fontSize: v,
                                                        } as any)
                                                    }
                                                    suffix="mm"
                                                />
                                            </PropRow>
                                            <PropRow label="Style">
                                                <div className="flex gap-1">
                                                    {(
                                                        [
                                                            {
                                                                key: 'bold',
                                                                icon: (
                                                                    <Bold
                                                                        size={
                                                                            13
                                                                        }
                                                                    />
                                                                ),
                                                                on:
                                                                    t.fontWeight ===
                                                                    'bold',
                                                                set: {
                                                                    fontWeight:
                                                                        t.fontWeight ===
                                                                        'bold'
                                                                            ? 'normal'
                                                                            : 'bold',
                                                                },
                                                                title: 'Bold',
                                                            },
                                                            {
                                                                key: 'italic',
                                                                icon: (
                                                                    <Italic
                                                                        size={
                                                                            13
                                                                        }
                                                                    />
                                                                ),
                                                                on:
                                                                    t.fontStyle ===
                                                                    'italic',
                                                                set: {
                                                                    fontStyle:
                                                                        t.fontStyle ===
                                                                        'italic'
                                                                            ? 'normal'
                                                                            : 'italic',
                                                                },
                                                                title: 'Italic',
                                                            },
                                                            {
                                                                key: 'underline',
                                                                icon: (
                                                                    <Underline
                                                                        size={
                                                                            13
                                                                        }
                                                                    />
                                                                ),
                                                                on:
                                                                    t.textDecoration ===
                                                                    'underline',
                                                                set: {
                                                                    textDecoration:
                                                                        t.textDecoration ===
                                                                        'underline'
                                                                            ? ''
                                                                            : 'underline',
                                                                },
                                                                title: 'Underline',
                                                            },
                                                            {
                                                                key: 'left',
                                                                icon: (
                                                                    <AlignLeft
                                                                        size={
                                                                            13
                                                                        }
                                                                    />
                                                                ),
                                                                on:
                                                                    t.align ===
                                                                    'left',
                                                                set: {
                                                                    align: 'left',
                                                                },
                                                                title: 'Align left',
                                                            },
                                                            {
                                                                key: 'center',
                                                                icon: (
                                                                    <AlignCenter
                                                                        size={
                                                                            13
                                                                        }
                                                                    />
                                                                ),
                                                                on:
                                                                    t.align ===
                                                                    'center',
                                                                set: {
                                                                    align: 'center',
                                                                },
                                                                title: 'Align center',
                                                            },
                                                            {
                                                                key: 'right',
                                                                icon: (
                                                                    <AlignRight
                                                                        size={
                                                                            13
                                                                        }
                                                                    />
                                                                ),
                                                                on:
                                                                    t.align ===
                                                                    'right',
                                                                set: {
                                                                    align: 'right',
                                                                },
                                                                title: 'Align right',
                                                            },
                                                        ] as const
                                                    ).map((item) => (
                                                        <button
                                                            key={item.key}
                                                            type="button"
                                                            title={item.title}
                                                            aria-pressed={
                                                                item.on
                                                            }
                                                            onClick={() =>
                                                                onUpdate(
                                                                    el.id,
                                                                    item.set as any,
                                                                )
                                                            }
                                                            className={`flex h-7 w-7 items-center justify-center rounded border transition-all ${
                                                                item.on
                                                                    ? 'border-primary bg-primary text-primary-foreground'
                                                                    : 'border-border bg-card text-muted-foreground hover:text-foreground'
                                                            }`}
                                                        >
                                                            {item.icon}
                                                        </button>
                                                    ))}
                                                </div>
                                            </PropRow>
                                            <PropRow label="Spacing">
                                                <NumInput
                                                    value={t.letterSpacing || 0}
                                                    min={-5}
                                                    max={40}
                                                    step={0.25}
                                                    onChange={(v) =>
                                                        onUpdate(el.id, {
                                                            letterSpacing: v,
                                                        } as any)
                                                    }
                                                    suffix="mm"
                                                />
                                            </PropRow>
                                            <PropRow label="Leading">
                                                <NumInput
                                                    value={t.lineHeight ?? 1.2}
                                                    min={0.6}
                                                    max={3}
                                                    step={0.05}
                                                    onChange={(v) =>
                                                        onUpdate(el.id, {
                                                            lineHeight: v,
                                                        } as any)
                                                    }
                                                    suffix="×"
                                                />
                                            </PropRow>
                                            <PropRow label="Color">
                                                <div className="color-input-row">
                                                    <input
                                                        type="color"
                                                        className="color-picker-input"
                                                        value={t.fill}
                                                        onChange={(e) =>
                                                            onUpdate(el.id, {
                                                                fill: e.target
                                                                    .value,
                                                            } as any)
                                                        }
                                                    />
                                                    <HexInput
                                                        label="Text colour code"
                                                        value={t.fill}
                                                        onChange={(fill) =>
                                                            onUpdate(el.id, {
                                                                fill,
                                                            } as any)
                                                        }
                                                    />
                                                </div>
                                            </PropRow>

                                            <div className="prop-divider" />
                                            <TextEffectsPanel
                                                element={t}
                                                onUpdate={onUpdate}
                                            />
                                        </>
                                    );
                                })()}

                            {/* Shape Properties */}
                            {el.type === 'shape' &&
                                (() => {
                                    const s = el as ShapeElement;

                                    return (
                                        <>
                                            <span
                                                className="sidebar-sublabel"
                                                style={{
                                                    display: 'block',
                                                    marginBottom: '6px',
                                                }}
                                            >
                                                Appearance
                                            </span>
                                            <PropRow label="Fill">
                                                <div className="color-input-row">
                                                    <input
                                                        type="color"
                                                        className="color-picker-input"
                                                        value={
                                                            /^#[0-9a-f]{6}$/i.test(
                                                                s.fill,
                                                            )
                                                                ? s.fill
                                                                : '#6366f1'
                                                        }
                                                        onChange={(e) =>
                                                            onUpdate(el.id, {
                                                                fill: e.target
                                                                    .value,
                                                            } as any)
                                                        }
                                                    />
                                                    <HexInput
                                                        label="Fill colour code"
                                                        value={s.fill}
                                                        onChange={(fill) =>
                                                            onUpdate(el.id, {
                                                                fill,
                                                            } as any)
                                                        }
                                                    />
                                                    <button
                                                        type="button"
                                                        title="No fill, outline only"
                                                        aria-pressed={
                                                            s.fill ===
                                                            'transparent'
                                                        }
                                                        onClick={() =>
                                                            onUpdate(el.id, {
                                                                fill:
                                                                    s.fill ===
                                                                    'transparent'
                                                                        ? '#6366f1'
                                                                        : 'transparent',
                                                                strokeWidth:
                                                                    s.fill !==
                                                                        'transparent' &&
                                                                    s.strokeWidth ===
                                                                        0
                                                                        ? 1.5
                                                                        : s.strokeWidth,
                                                            } as any)
                                                        }
                                                        className={`rounded border px-1.5 text-[10px] font-bold ${s.fill === 'transparent' ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground'}`}
                                                    >
                                                        None
                                                    </button>
                                                </div>
                                            </PropRow>
                                            {s.shapeType === 'rect' && (
                                                <PropRow label="Corners">
                                                    <NumInput
                                                        value={
                                                            s.cornerRadius ?? 0
                                                        }
                                                        min={0}
                                                        max={
                                                            Math.min(
                                                                s.width,
                                                                s.height,
                                                            ) / 2
                                                        }
                                                        onChange={(v) =>
                                                            onUpdate(el.id, {
                                                                cornerRadius: v,
                                                            } as any)
                                                        }
                                                        suffix="mm"
                                                    />
                                                </PropRow>
                                            )}
                                            <PropRow label="Stroke">
                                                <div className="color-input-row">
                                                    <input
                                                        type="color"
                                                        className="color-picker-input"
                                                        value={
                                                            s.stroke ===
                                                            'transparent'
                                                                ? '#ffffff'
                                                                : s.stroke
                                                        }
                                                        onChange={(e) =>
                                                            onUpdate(el.id, {
                                                                stroke: e.target
                                                                    .value,
                                                            } as any)
                                                        }
                                                    />
                                                    <NumInput
                                                        value={s.strokeWidth}
                                                        min={0}
                                                        max={20}
                                                        onChange={(v) =>
                                                            onUpdate(el.id, {
                                                                strokeWidth: v,
                                                            } as any)
                                                        }
                                                        suffix="mm"
                                                    />
                                                </div>
                                            </PropRow>
                                        </>
                                    );
                                })()}

                            {el.type === 'line' &&
                                (() => {
                                    const l = el as LineElement;
                                    const style = !l.dash?.length
                                        ? 'solid'
                                        : l.dash[0] <= l.strokeWidth * 1.5
                                          ? 'dotted'
                                          : 'dashed';

                                    return (
                                        <>
                                            <span
                                                className="sidebar-sublabel"
                                                style={{
                                                    display: 'block',
                                                    marginBottom: '6px',
                                                }}
                                            >
                                                Line
                                            </span>
                                            <PropRow label="Color">
                                                <div className="color-input-row">
                                                    <input
                                                        type="color"
                                                        className="color-picker-input"
                                                        value={l.stroke}
                                                        onChange={(e) =>
                                                            onUpdate(el.id, {
                                                                stroke: e.target
                                                                    .value,
                                                            } as any)
                                                        }
                                                    />
                                                    <NumInput
                                                        value={l.strokeWidth}
                                                        min={0.2}
                                                        max={30}
                                                        step={0.2}
                                                        onChange={(v) =>
                                                            onUpdate(el.id, {
                                                                strokeWidth: v,
                                                            } as any)
                                                        }
                                                        suffix="mm"
                                                    />
                                                </div>
                                            </PropRow>
                                            <PropRow label="Style">
                                                <select
                                                    className="prop-select"
                                                    value={style}
                                                    onChange={(e) => {
                                                        const w = Math.max(
                                                            l.strokeWidth,
                                                            0.5,
                                                        );
                                                        const dash =
                                                            e.target.value ===
                                                            'solid'
                                                                ? []
                                                                : e.target
                                                                        .value ===
                                                                    'dotted'
                                                                  ? [w, w * 2]
                                                                  : [
                                                                        w * 4,
                                                                        w * 2.5,
                                                                    ];
                                                        onUpdate(el.id, {
                                                            dash,
                                                        } as any);
                                                    }}
                                                >
                                                    <option value="solid">
                                                        Solid
                                                    </option>
                                                    <option value="dashed">
                                                        Dashed
                                                    </option>
                                                    <option value="dotted">
                                                        Dotted
                                                    </option>
                                                </select>
                                            </PropRow>
                                            <PropRow label="Ends">
                                                <select
                                                    className="prop-select"
                                                    value={l.lineCap || 'round'}
                                                    onChange={(e) =>
                                                        onUpdate(el.id, {
                                                            lineCap:
                                                                e.target.value,
                                                        } as any)
                                                    }
                                                >
                                                    <option value="round">
                                                        Round
                                                    </option>
                                                    <option value="butt">
                                                        Flat
                                                    </option>
                                                    <option value="square">
                                                        Square
                                                    </option>
                                                </select>
                                            </PropRow>
                                        </>
                                    );
                                })()}

                            {/* Element Actions */}
                            <div className="prop-divider" />
                            <div className="element-actions">
                                <button
                                    className="action-btn"
                                    onClick={() => onDuplicate(el.id)}
                                    title="Duplicate"
                                >
                                    <svg
                                        width="14"
                                        height="14"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.8"
                                    >
                                        <rect
                                            x="9"
                                            y="9"
                                            width="13"
                                            height="13"
                                            rx="2"
                                        />
                                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                                    </svg>
                                    Duplicate
                                </button>
                                {onBringToFront ? (
                                    <button
                                        className="action-btn"
                                        onClick={() => onBringToFront(el.id)}
                                    >
                                        To Front
                                    </button>
                                ) : (
                                    <button
                                        className="action-btn"
                                        onClick={() => onBringForward(el.id)}
                                    >
                                        Forward
                                    </button>
                                )}
                                {onSendToBack ? (
                                    <button
                                        className="action-btn"
                                        onClick={() => onSendToBack(el.id)}
                                    >
                                        To Back
                                    </button>
                                ) : (
                                    <button
                                        className="action-btn"
                                        onClick={() => onSendBackward(el.id)}
                                    >
                                        Backward
                                    </button>
                                )}
                                <button
                                    className="action-btn action-btn--danger"
                                    onClick={() => onDelete(el.id)}
                                >
                                    Delete
                                </button>
                            </div>
                        </div>
                    }
                </section>
            )}

            {/* ── Layers Panel ── */}
            {showLayers && (
                <section className="sidebar-section sidebar-section--grow">
                    {el && (
                        <div style={{ padding: '10px 12px 6px' }}>
                            <p className="sidebar-label">
                                Layers ({elements.length})
                            </p>
                        </div>
                    )}

                    <div
                        className="sidebar-section-content"
                        style={{ paddingTop: 0 }}
                    >
                        {elements.length === 0 ? (
                            <p className="sidebar-empty-hint">
                                No elements added yet. Select tools or graphics
                                on the left.
                            </p>
                        ) : (
                            <ul
                                className="layers-list"
                                role="listbox"
                                aria-label="Design layers"
                            >
                                {[...elements].reverse().map((layer) => {
                                    const isActive = layer.id === selectedId;
                                    const isEditing = editingId === layer.id;

                                    return (
                                        <li
                                            key={layer.id}
                                            className={`layer-item ${isActive ? 'layer-item--active' : ''} ${!layer.visible ? 'layer-item--hidden' : ''} ${layer.locked ? 'layer-item--locked' : ''}`}
                                            onClick={() => onSelect(layer.id)}
                                            role="option"
                                            aria-selected={isActive}
                                        >
                                            <span className="layer-icon">
                                                {layer.type === 'text' ? (
                                                    'T'
                                                ) : layer.type === 'image' ? (
                                                    <Image
                                                        size="1em"
                                                        aria-hidden="true"
                                                    />
                                                ) : layer.type === 'sticker' ? (
                                                    '✦'
                                                ) : layer.type === 'line' ? (
                                                    '─'
                                                ) : (
                                                    '◼'
                                                )}
                                            </span>

                                            {isEditing ? (
                                                <input
                                                    className="layer-name-input"
                                                    value={editName}
                                                    onChange={(e) =>
                                                        setEditName(
                                                            e.target.value,
                                                        )
                                                    }
                                                    onBlur={() =>
                                                        saveRename(layer.id)
                                                    }
                                                    onKeyDown={(e) =>
                                                        e.key === 'Enter' &&
                                                        saveRename(layer.id)
                                                    }
                                                    autoFocus
                                                />
                                            ) : (
                                                <span
                                                    className="layer-name"
                                                    onDoubleClick={(e) => {
                                                        e.stopPropagation();
                                                        startRename(layer);
                                                    }}
                                                >
                                                    {layer.name}
                                                </span>
                                            )}

                                            <span
                                                className="layer-type"
                                                title="Piece"
                                            >
                                                {panels.find(
                                                    (panel) =>
                                                        panel.id ===
                                                        (layer.panel ===
                                                        ('sleeve' as string)
                                                            ? 'sleeve_left'
                                                            : (layer.panel ??
                                                              'front')),
                                                )?.label ?? layer.type}
                                            </span>

                                            <div
                                                className="layer-actions"
                                                onClick={(e) =>
                                                    e.stopPropagation()
                                                }
                                            >
                                                {onToggleVisibility && (
                                                    <button
                                                        type="button"
                                                        aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name}`}
                                                        className={`layer-action-btn ${!layer.visible ? 'layer-action-btn--active' : ''}`}
                                                        onClick={() =>
                                                            onToggleVisibility(
                                                                layer.id,
                                                            )
                                                        }
                                                    >
                                                        {layer.visible ? (
                                                            <Eye
                                                                size="1em"
                                                                aria-hidden="true"
                                                            />
                                                        ) : (
                                                            <EyeOff
                                                                size="1em"
                                                                aria-hidden="true"
                                                            />
                                                        )}
                                                    </button>
                                                )}
                                                {onToggleLock && (
                                                    <button
                                                        type="button"
                                                        aria-label={`${layer.locked ? 'Unlock' : 'Lock'} ${layer.name}`}
                                                        className={`layer-action-btn ${layer.locked ? 'layer-action-btn--active' : ''}`}
                                                        onClick={() =>
                                                            onToggleLock(
                                                                layer.id,
                                                            )
                                                        }
                                                    >
                                                        {layer.locked ? (
                                                            <Lock
                                                                size="1em"
                                                                aria-hidden="true"
                                                            />
                                                        ) : (
                                                            <LockOpen
                                                                size="1em"
                                                                aria-hidden="true"
                                                            />
                                                        )}
                                                    </button>
                                                )}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                </section>
            )}
        </aside>
    );
}
