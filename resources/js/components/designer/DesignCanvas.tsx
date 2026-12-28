import Konva from 'konva';
import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    Ellipse,
    Image as KonvaImage,
    Layer,
    Line,
    Path,
    Rect,
    Shape,
    Stage,
    Text,
    Transformer,
} from 'react-konva';
import useImage from 'use-image';
import { useAppearance } from '../../hooks/use-appearance';
import { paintBackground } from '../../lib/backgrounds/render';
import { clampZoom, TOUCH } from '../../lib/canvas-zoom';
import { ensureFonts, fontStack, textFamilies } from '../../lib/designer-fonts';
import { layoutText, shapePolygon } from '../../lib/element-render';
import type { Panel } from '../../lib/garment-template';
import { legacyToMm } from '../../lib/panel-space';
import { zonesFor } from '../../lib/placement-zones';
import { elementOnPanel } from '../../lib/production-doc';
import { konvaFontStyle } from '../../lib/text-metrics';
import type {
    BackgroundElement,
    DesignElement,
    ImageElement,
    LineElement,
    ShapeElement,
    ShirtView,
    StickerElement,
    TextElement,
} from '../../types/designer';

const RULER = 24;
const PAD = 26;
const SNAP_PX = 7;
const ANGLE_SNAPS = [0, 45, 90, 135, 180, 225, 270, 315];

// A phone has three pixels to a point. Two are sharp enough, and dragging stays smooth.
if (TOUCH) {
    Konva.pixelRatio = Math.min(window.devicePixelRatio, 2);
}

/** A millimetre of the piece, and where on the screen it should be. */
type Hold = { clientX: number; clientY: number; mmX: number; mmY: number };

type Handlers = {
    select: (id: string) => void;
    dragStart: (id: string) => void;
    dragMove: (id: string, node: Konva.Node) => void;
    dragEnd: (id: string, node: Konva.Node) => void;
    transformEnd: (id: string, node: Konva.Node) => void;
    edit: (id: string) => void;
    live: (id: string, attrs: Partial<DesignElement>) => void;
};

interface DesignCanvasProps {
    stageRef: React.RefObject<any>;
    elements: DesignElement[];
    selectedId: string | null;
    shirtColor: string;
    panel: Panel;
    activeView: ShirtView;
    zoom?: number;
    showGrid?: boolean;
    snapEnabled?: boolean;
    showGuides?: boolean;
    showCutPreview?: boolean;
    /** A zone to outline even when the zone overlay is off, for example while hovering its chip. */
    highlightZoneId?: string | null;
    onSelect: (id: string | null) => void;
    onUpdateLive: (id: string, attrs: Partial<DesignElement>) => void;
    onUpdateCommit: (id: string, attrs: Partial<DesignElement>) => void;
    onZoomChange?: (zoom: number) => void;
    onDrawFinish?: () => void;
}

const round = (value: number) => Math.round(value * 10) / 10;

/** The rotate handle stands this far from its layer. Near the top of the piece it goes below, or it is cut off. */
const ROTATE_REACH = 60;

/** A finger is wider than the handle it aims at. */
function easyToGrab(anchor: Konva.Rect) {
    anchor.hitStrokeWidth(22);
}

// ── Element nodes ────────────────────────────────────────────────────────────

function stageCursor() {
    return {
        onMouseEnter: (event: Konva.KonvaEventObject<MouseEvent>) => {
            const container = event.target.getStage()?.container();

            if (container) {
                container.style.cursor = event.target.draggable()
                    ? 'move'
                    : 'not-allowed';
            }
        },
        onMouseLeave: (event: Konva.KonvaEventObject<MouseEvent>) => {
            const container = event.target.getStage()?.container();

            if (container) {
                container.style.cursor = 'default';
            }
        },
    };
}

function nodeProps(
    el: DesignElement,
    height: number,
    handlers: Handlers,
    hidden = false,
) {
    const cursor = stageCursor();

    return {
        id: el.id,
        name: 'element',
        x: el.x + el.width / 2,
        y: el.y + height / 2,
        offsetX: el.width / 2,
        offsetY: height / 2,
        rotation: el.rotation || 0,
        scaleX: el.scaleX || 1,
        scaleY: el.scaleY || 1,
        opacity: el.opacity ?? 1,
        visible: el.visible && !hidden,
        draggable: !el.locked && el.visible,
        // Something that cannot be moved must not stop a finger from scrolling the piece.
        preventDefault: !el.locked,
        onMouseDown: (event: Konva.KonvaEventObject<MouseEvent>) => {
            event.cancelBubble = true;
            handlers.select(el.id);
        },
        onTap: (event: Konva.KonvaEventObject<Event>) => {
            event.cancelBubble = true;
            handlers.select(el.id);
        },
        onDragStart: () => handlers.dragStart(el.id),
        onDragMove: (event: Konva.KonvaEventObject<DragEvent>) =>
            handlers.dragMove(el.id, event.target),
        onDragEnd: (event: Konva.KonvaEventObject<DragEvent>) =>
            handlers.dragEnd(el.id, event.target),
        onTransformEnd: (event: Konva.KonvaEventObject<Event>) =>
            handlers.transformEnd(el.id, event.target),
        ...cursor,
    };
}

function TextNode({
    el,
    handlers,
    hidden,
}: {
    el: TextElement;
    handlers: Handlers;
    hidden: boolean;
}) {
    const layout = layoutText(el);
    const props = nodeProps(el, layout.height, handlers, hidden);

    // The saved box height follows the wrapped text, so alignment and snapping use the real size.
    useEffect(() => {
        if (Math.abs(layout.height - el.height) > 0.2) {
            handlers.live(el.id, { height: round(layout.height) });
        }
    }, [layout.height, el.height, el.id, handlers]);

    return (
        <Text
            {...props}
            text={layout.lines.join('\n')}
            width={el.width}
            wrap="none"
            fontSize={layout.fontSize}
            lineHeight={el.lineHeight || 1.2}
            fontFamily={fontStack(el.fontFamily)}
            fontStyle={konvaFontStyle(el)}
            textDecoration={el.textDecoration}
            align={el.align}
            letterSpacing={el.letterSpacing || 0}
            fill={el.fill}
            stroke={el.stroke || undefined}
            strokeWidth={el.stroke ? el.strokeWidth || 0 : 0}
            fillAfterStrokeEnabled
            lineJoin="round"
            shadowColor={
                el.shadowBlur ? el.shadowColor || 'rgba(0,0,0,0.5)' : undefined
            }
            shadowBlur={el.shadowBlur || 0}
            shadowOffsetX={el.shadowOffsetX || 0}
            shadowOffsetY={el.shadowOffsetY || 0}
            shadowForStrokeEnabled={false}
            onDblClick={() => handlers.edit(el.id)}
            onDblTap={() => handlers.edit(el.id)}
        />
    );
}

function ImageNode({ el, handlers }: { el: ImageElement; handlers: Handlers }) {
    const [image] = useImage(el.src, 'anonymous');

    return (
        <KonvaImage
            {...nodeProps(el, el.height, handlers)}
            image={image}
            width={el.width}
            height={el.height}
        />
    );
}

function StickerNode({
    el,
    handlers,
}: {
    el: StickerElement;
    handlers: Handlers;
}) {
    const [image] = useImage(
        `data:image/svg+xml;charset=utf-8,${encodeURIComponent(el.svg)}`,
    );

    return (
        <KonvaImage
            {...nodeProps(el, el.height, handlers)}
            image={image}
            width={el.width}
            height={el.height}
        />
    );
}

function LineNode({
    el,
    handlers,
    hitWidth,
}: {
    el: LineElement;
    handlers: Handlers;
    hitWidth: number;
}) {
    return (
        <Line
            {...nodeProps(el, el.height, handlers)}
            points={el.points?.length ? el.points : [0, 0, el.width, 0]}
            stroke={el.stroke}
            strokeWidth={el.strokeWidth}
            lineCap={el.lineCap || 'round'}
            lineJoin={el.lineJoin || 'round'}
            dash={el.dash?.length ? el.dash : undefined}
            hitStrokeWidth={Math.max(el.strokeWidth, hitWidth)}
        />
    );
}

function ShapeNode({ el, handlers }: { el: ShapeElement; handlers: Handlers }) {
    const props = nodeProps(el, el.height, handlers);
    const common = {
        fill: el.fill && el.fill !== 'transparent' ? el.fill : undefined,
        stroke: el.strokeWidth > 0 ? el.stroke : undefined,
        strokeWidth: el.strokeWidth || 0,
        lineJoin: 'round' as const,
        perfectDrawEnabled: false,
    };

    if (el.shapeType === 'circle') {
        // An ellipse sits on its own centre, so it needs no offset.
        return (
            <Ellipse
                {...props}
                offsetX={0}
                offsetY={0}
                radiusX={el.width / 2}
                radiusY={el.height / 2}
                {...common}
            />
        );
    }

    const polygon = shapePolygon(el.shapeType, el.width, el.height);

    if (polygon) {
        return <Line {...props} points={polygon} closed {...common} />;
    }

    return (
        <Rect
            {...props}
            width={el.width}
            height={el.height}
            cornerRadius={el.cornerRadius ?? 0}
            {...common}
        />
    );
}

// ── Canvas ───────────────────────────────────────────────────────────────────

export default function DesignCanvas({
    stageRef,
    elements,
    selectedId,
    shirtColor,
    panel,
    activeView,
    zoom = 1,
    showGrid = false,
    snapEnabled = true,
    showGuides = true,
    showCutPreview = true,
    highlightZoneId = null,
    onSelect,
    onUpdateLive,
    onUpdateCommit,
    onZoomChange,
    onDrawFinish,
}: DesignCanvasProps) {
    const hostRef = useRef<HTMLDivElement>(null);
    const sheetRef = useRef<HTMLDivElement>(null);
    const contentLayerRef = useRef<Konva.Layer>(null);
    const guideLayerRef = useRef<Konva.Layer>(null);
    const transformerRef = useRef<Konva.Transformer>(null);
    const anchorRef = useRef<string>('');
    const statusRef = useRef<HTMLSpanElement>(null);
    const cursorXRef = useRef<HTMLDivElement>(null);
    const cursorYRef = useRef<HTMLDivElement>(null);
    const zoomAnchor = useRef<Hold | null>(null);
    const centre = useRef<Hold | null>(null);
    const pinching = useRef(false);
    const [viewport, setViewport] = useState({ width: 900, height: 640 });
    const [fontsReady, setFontsReady] = useState(0);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [panMode, setPanMode] = useState(false);

    // ── Elements on this piece, in millimetres ────────────────────────────────
    const shown = useMemo(
        () =>
            elements
                .filter(
                    (el) =>
                        el.type !== 'background' &&
                        elementOnPanel(el, activeView),
                )
                .map((el) => legacyToMm(el, panel)),
        [elements, activeView, panel],
    );
    // The background is part of the cloth here: it is drawn under the guides and cannot be picked up.
    const background = elements.find(
        (el): el is BackgroundElement =>
            el.type === 'background' &&
            el.visible &&
            elementOnPanel(el, activeView),
    );
    const selected = shown.find((el) => el.id === selectedId) ?? null;
    const families = useMemo(() => textFamilies(shown).join('|'), [shown]);

    // Text is measured with the loaded font, so lay it out again once the fonts arrive.
    useEffect(() => {
        if (!families) {
            return;
        }

        let live = true;
        void ensureFonts(families.split('|')).then(() => {
            if (live) {
                setFontsReady((count) => count + 1);
            }
        });

        return () => {
            live = false;
        };
    }, [families]);

    // ── Size on screen ────────────────────────────────────────────────────────
    useEffect(() => {
        const host = hostRef.current;

        if (!host) {
            return;
        }

        // offsetWidth ignores scrollbars, so zooming in cannot change the fitted size and loop.
        const measure = () =>
            setViewport({ width: host.offsetWidth, height: host.offsetHeight });
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(host);

        return () => observer.disconnect();
    }, []);

    const fit = Math.max(
        0.05,
        Math.min(
            (viewport.width - RULER - PAD * 2 - 18) / panel.widthMm,
            (viewport.height - RULER - PAD * 2 - 18) / panel.heightMm,
        ),
    );
    const scale = fit * zoom;
    const stageWidth = Math.max(40, panel.widthMm * scale);
    const stageHeight = Math.max(40, panel.heightMm * scale);

    const zoomRef = useRef(zoom);
    const scaleRef = useRef(scale);

    /** The millimetre under a point of the screen. */
    const under = useCallback((clientX: number, clientY: number): Hold => {
        const box = sheetRef.current?.getBoundingClientRect();

        return {
            clientX,
            clientY,
            mmX: (clientX - (box?.left ?? 0) - RULER) / scaleRef.current,
            mmY: (clientY - (box?.top ?? 0) - RULER) / scaleRef.current,
        };
    }, []);

    const underCentre = useCallback(() => {
        const box = hostRef.current?.getBoundingClientRect();

        centre.current = box
            ? under(box.left + box.width / 2, box.top + box.height / 2)
            : null;
    }, [under]);

    /** Scrolls so that the millimetre is at its place on the screen. */
    const bringTo = useCallback(({ clientX, clientY, mmX, mmY }: Hold) => {
        const host = hostRef.current;
        const box = sheetRef.current?.getBoundingClientRect();

        if (host && box) {
            host.scrollLeft +=
                box.left + RULER + mmX * scaleRef.current - clientX;
            host.scrollTop +=
                box.top + RULER + mmY * scaleRef.current - clientY;
        }
    }, []);

    // Zoom around the pointer or the fingers; with the buttons, around the middle of the view.
    useLayoutEffect(() => {
        const zoomed = scaleRef.current !== scale;
        zoomRef.current = zoom;
        scaleRef.current = scale;
        const hold = zoomAnchor.current ?? centre.current;
        zoomAnchor.current = null;

        if (zoomed && hold) {
            bringTo(hold);
        }

        underCentre();
    }, [zoom, scale, bringTo, underCentre]);

    useEffect(() => {
        const host = hostRef.current;

        if (!host || !onZoomChange) {
            return;
        }

        const zoomTo = (zoom: number, hold: Hold) => {
            const next = clampZoom(zoom);

            if (next === zoomRef.current) {
                bringTo(hold);
            } else {
                zoomAnchor.current = hold;
                onZoomChange(next);
            }
        };

        // Two fingers zoom and move the piece. The canvas itself must not see them, or it drags a layer along.
        let pinch: { spread: number; zoom: number; hold: Hold } | null = null;
        const fingers = ({ touches: [a, b] }: TouchEvent) => ({
            spread: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
            clientX: (a.clientX + b.clientX) / 2,
            clientY: (a.clientY + b.clientY) / 2,
        });
        const onTouchStart = (event: TouchEvent) => {
            if (event.touches.length < 2) {
                return;
            }

            event.stopPropagation();
            pinching.current = true;
            stageRef.current
                ?.find((node: Konva.Node) => node.isDragging())
                .forEach((node: Konva.Node) => node.stopDrag());
            const { spread, clientX, clientY } = fingers(event);
            pinch = {
                spread,
                zoom: zoomRef.current,
                hold: under(clientX, clientY),
            };
        };
        const onTouchMove = (event: TouchEvent) => {
            if (!pinching.current) {
                return;
            }

            event.stopPropagation();

            if (event.cancelable) {
                event.preventDefault();
            }

            if (pinch && event.touches.length > 1) {
                const { spread, clientX, clientY } = fingers(event);
                zoomTo((pinch.zoom * spread) / pinch.spread, {
                    ...pinch.hold,
                    clientX,
                    clientY,
                });
            }
        };
        const onTouchEnd = (event: TouchEvent) => {
            pinch = null;

            // The last finger to leave ends it, so a lifted finger does not turn the other into a drag.
            if (event.touches.length === 0) {
                pinching.current = false;
            }
        };

        const onWheel = (event: WheelEvent) => {
            if (!event.ctrlKey && !event.metaKey) {
                return;
            }

            event.preventDefault();
            zoomTo(
                zoomRef.current * Math.exp(-event.deltaY * 0.0016),
                under(event.clientX, event.clientY),
            );
        };

        const early = { capture: true, passive: false };
        host.addEventListener('wheel', onWheel, { passive: false });
        host.addEventListener('touchstart', onTouchStart, early);
        host.addEventListener('touchmove', onTouchMove, early);
        host.addEventListener('touchend', onTouchEnd, early);
        host.addEventListener('touchcancel', onTouchEnd, early);

        return () => {
            host.removeEventListener('wheel', onWheel);
            host.removeEventListener('touchstart', onTouchStart, early);
            host.removeEventListener('touchmove', onTouchMove, early);
            host.removeEventListener('touchend', onTouchEnd, early);
            host.removeEventListener('touchcancel', onTouchEnd, early);
        };
    }, [onZoomChange, stageRef, under, bringTo]);

    // ── Hand tool: hold Space, or drag with the middle button ────────────────
    useEffect(() => {
        const typing = (target: EventTarget | null) => {
            const element = target as HTMLElement | null;
            const tag = element?.tagName;

            // Space belongs to a focused control, so only take it from the page or the canvas.
            return (
                tag === 'INPUT' ||
                tag === 'TEXTAREA' ||
                tag === 'SELECT' ||
                tag === 'BUTTON' ||
                tag === 'A' ||
                Boolean(element?.isContentEditable)
            );
        };
        const down = (event: KeyboardEvent) => {
            if (event.code === 'Space' && !typing(event.target)) {
                event.preventDefault();
                setPanMode(true);
            }
        };
        const up = (event: KeyboardEvent) => {
            if (event.code === 'Space') {
                setPanMode(false);
            }
        };

        const release = () => setPanMode(false);

        window.addEventListener('keydown', down);
        window.addEventListener('keyup', up);
        window.addEventListener('blur', release);

        return () => {
            window.removeEventListener('keydown', down);
            window.removeEventListener('keyup', up);
            window.removeEventListener('blur', release);
        };
    }, []);

    const dragPan = useCallback(
        (event: React.MouseEvent) => {
            const host = hostRef.current;

            if (
                !host ||
                (event.button !== 1 && !(panMode && event.button === 0))
            ) {
                return;
            }

            event.preventDefault();
            const start = {
                x: event.clientX,
                y: event.clientY,
                left: host.scrollLeft,
                top: host.scrollTop,
            };
            const move = (next: MouseEvent) => {
                host.scrollLeft = start.left - (next.clientX - start.x);
                host.scrollTop = start.top - (next.clientY - start.y);
            };
            const stop = () => {
                window.removeEventListener('mousemove', move);
                window.removeEventListener('mouseup', stop);
            };

            window.addEventListener('mousemove', move);
            window.addEventListener('mouseup', stop);
        },
        [panMode],
    );

    // ── Selection handle ──────────────────────────────────────────────────────
    const signature = shown
        .map(
            (el) =>
                `${el.id}:${el.width}:${el.height}:${el.rotation}:${el.locked}`,
        )
        .join('|');
    const selectedElementId = selected?.id ?? null;
    const selectedLocked = selected?.locked ?? false;

    useLayoutEffect(() => {
        const transformer = transformerRef.current;
        const layer = contentLayerRef.current;

        if (!transformer || !layer) {
            return;
        }

        const node =
            selectedElementId &&
            !selectedLocked &&
            editingId !== selectedElementId
                ? layer.findOne(`#${selectedElementId}`)
                : null;
        transformer.nodes(node ? [node] : []);
        transformer.getLayer()?.batchDraw();
    }, [
        selectedElementId,
        selectedLocked,
        signature,
        editingId,
        fontsReady,
        scale,
    ]);

    // ── Smart guides ──────────────────────────────────────────────────────────
    const targets = useMemo(() => {
        const safeLeft = panel.safeMm;
        const safeTop = panel.safeMm;
        const safeRight = panel.widthMm - panel.safeMm;
        const safeBottom = panel.heightMm - panel.safeMm;
        const others = shown.filter((el) => el.id !== selectedId && el.visible);

        return {
            vertical: [
                safeLeft,
                panel.widthMm / 2,
                safeRight,
                ...others.flatMap((el) => [
                    el.x,
                    el.x + el.width / 2,
                    el.x + el.width,
                ]),
            ],
            horizontal: [
                safeTop,
                panel.heightMm / 2,
                safeBottom,
                ...others.flatMap((el) => [
                    el.y,
                    el.y + el.height / 2,
                    el.y + el.height,
                ]),
            ],
        };
    }, [panel, shown, selectedId]);

    const clearGuides = useCallback(() => {
        guideLayerRef.current?.destroyChildren();
        guideLayerRef.current?.batchDraw();
    }, []);

    const drawGuides = useCallback(
        (vertical: number[], horizontal: number[]) => {
            const layer = guideLayerRef.current;

            if (!layer) {
                return;
            }

            layer.destroyChildren();
            const style = {
                stroke: '#ff4df0',
                strokeWidth: 1,
                strokeScaleEnabled: false,
                dash: [5, 4],
                listening: false,
            };

            for (const x of vertical) {
                layer.add(
                    new Konva.Line({
                        points: [x, -20, x, panel.heightMm + 20],
                        ...style,
                    }),
                );
            }

            for (const y of horizontal) {
                layer.add(
                    new Konva.Line({
                        points: [-20, y, panel.widthMm + 20, y],
                        ...style,
                    }),
                );
            }

            layer.batchDraw();
        },
        [panel.heightMm, panel.widthMm],
    );

    const readout = useCallback((node: Konva.Node, el: DesignElement) => {
        if (!statusRef.current) {
            return;
        }

        const rect = node.getClientRect({ skipShadow: true, skipStroke: true });
        const mm = (value: number) => (value / scaleRef.current).toFixed(1);
        statusRef.current.textContent = `X ${mm(rect.x)}   Y ${mm(rect.y)}   W ${mm(rect.width)}   H ${mm(rect.height)} mm${
            el.rotation ? `   ∠ ${Math.round(node.rotation())}°` : ''
        }`;
    }, []);

    const handlers = useMemo<Handlers>(
        () => ({
            select: (id) => onSelect(id),
            live: (id, attrs) => {
                // A saved design in stage pixels is converted to millimetres first; a height measured here must not be stored into it.
                if (elements.find((item) => item.id === id)?.units === 'mm') {
                    onUpdateLive(id, attrs);
                }
            },
            edit: (id) => {
                onSelect(id);
                setEditingId(id);
            },
            dragStart: () => {
                if (statusRef.current) {
                    statusRef.current.dataset.busy = '1';
                }
            },
            dragMove: (id, node) => {
                const el = shown.find((item) => item.id === id);

                if (!el) {
                    return;
                }

                if (snapEnabled) {
                    const rect = node.getClientRect({
                        skipShadow: true,
                        skipStroke: true,
                    });
                    const box = {
                        x: rect.x / scaleRef.current,
                        y: rect.y / scaleRef.current,
                        width: rect.width / scaleRef.current,
                        height: rect.height / scaleRef.current,
                    };
                    const limit = SNAP_PX / scaleRef.current;
                    const pick = (keys: number[], candidates: number[]) => {
                        let best: number | null = null;

                        for (const key of keys) {
                            for (const target of candidates) {
                                const delta = target - key;

                                if (
                                    Math.abs(delta) <= limit &&
                                    (best === null ||
                                        Math.abs(delta) < Math.abs(best))
                                ) {
                                    best = delta;
                                }
                            }
                        }

                        return best;
                    };
                    const dx = pick(
                        [box.x, box.x + box.width / 2, box.x + box.width],
                        targets.vertical,
                    );
                    const dy = pick(
                        [box.y, box.y + box.height / 2, box.y + box.height],
                        targets.horizontal,
                    );

                    if (dx !== null) {
                        node.x(node.x() + dx);
                    }

                    if (dy !== null) {
                        node.y(node.y() + dy);
                    }

                    const snapped = {
                        x: box.x + (dx ?? 0),
                        y: box.y + (dy ?? 0),
                        width: box.width,
                        height: box.height,
                    };
                    const near = (a: number, b: number) =>
                        Math.abs(a - b) < 0.05;
                    const vertical = targets.vertical.filter((t) =>
                        [
                            snapped.x,
                            snapped.x + snapped.width / 2,
                            snapped.x + snapped.width,
                        ].some((k) => near(k, t)),
                    );
                    const horizontal = targets.horizontal.filter((t) =>
                        [
                            snapped.y,
                            snapped.y + snapped.height / 2,
                            snapped.y + snapped.height,
                        ].some((k) => near(k, t)),
                    );
                    drawGuides(vertical, horizontal);
                }

                readout(node, el);
            },
            dragEnd: (id, node) => {
                const el = shown.find((item) => item.id === id);
                clearGuides();
                delete statusRef.current?.dataset.busy;

                if (!el) {
                    return;
                }

                // A second finger turned the drag into a zoom, so the layer goes back.
                if (pinching.current) {
                    node.position({
                        x: el.x + el.width / 2,
                        y: el.y + el.height / 2,
                    });

                    return;
                }

                onSelect(id);
                onUpdateCommit(id, {
                    x: round(node.x() - el.width / 2),
                    y: round(node.y() - el.height / 2),
                });
                onDrawFinish?.();
            },
            transformEnd: (id, node) => {
                const el = shown.find((item) => item.id === id);

                if (!el) {
                    return;
                }

                delete statusRef.current?.dataset.busy;
                const flipX = (el.scaleX || 1) < 0 ? -1 : 1;
                const flipY = (el.scaleY || 1) < 0 ? -1 : 1;
                const stretchX = Math.abs(node.scaleX());
                const stretchY = Math.abs(node.scaleY());
                const centreX = node.x();
                const centreY = node.y();
                node.scaleX(flipX);
                node.scaleY(flipY);
                const anchor = anchorRef.current;
                const sideOnly =
                    anchor === 'middle-left' || anchor === 'middle-right';
                let next: Partial<DesignElement>;

                if (el.type === 'text') {
                    const width = Math.max(6, el.width * stretchX);
                    const fontSize = sideOnly
                        ? el.fontSize
                        : Math.max(1.5, round(el.fontSize * stretchY));
                    const layout = layoutText(
                        { ...el, fontSize, width },
                        width,
                    );

                    next = {
                        x: round(centreX - width / 2),
                        y: round(centreY - layout.height / 2),
                        width: round(width),
                        height: round(layout.height),
                        fontSize,
                        rotation: round(node.rotation()),
                    } as Partial<TextElement>;
                } else if (el.type === 'line') {
                    const width = Math.max(4, el.width * stretchX);
                    const line = el as LineElement;
                    const points = (
                        line.points?.length
                            ? line.points
                            : [0, 0, line.width, 0]
                    ).map((value, index) =>
                        index % 2 === 0 ? value * stretchX : value,
                    );

                    next = {
                        x: round(centreX - width / 2),
                        y: round(centreY - el.height / 2),
                        width: round(width),
                        points,
                        rotation: round(node.rotation()),
                    } as Partial<LineElement>;
                } else {
                    const width = Math.max(2, el.width * stretchX);
                    const height = Math.max(2, el.height * stretchY);

                    next = {
                        x: round(centreX - width / 2),
                        y: round(centreY - height / 2),
                        width: round(width),
                        height: round(height),
                        rotation: round(node.rotation()),
                    };
                }

                onUpdateCommit(id, next);
                onDrawFinish?.();
            },
        }),
        [
            elements,
            shown,
            snapEnabled,
            targets,
            drawGuides,
            clearGuides,
            readout,
            onSelect,
            onUpdateLive,
            onUpdateCommit,
            onDrawFinish,
        ],
    );

    const deselect = useCallback(
        (event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
            const stage = event.target.getStage();

            if (
                event.target === stage ||
                event.target.getLayer() !== contentLayerRef.current
            ) {
                onSelect(null);
            }
        },
        [onSelect],
    );

    const trackPointer = useCallback(
        (event: Konva.KonvaEventObject<MouseEvent>) => {
            const stage = event.target.getStage();
            const pointer = stage?.getPointerPosition();

            if (!pointer) {
                return;
            }

            const mmX = pointer.x / scaleRef.current;
            const mmY = pointer.y / scaleRef.current;

            if (cursorXRef.current) {
                cursorXRef.current.style.transform = `translateX(${pointer.x}px)`;
                cursorXRef.current.style.opacity = '1';
            }

            if (cursorYRef.current) {
                cursorYRef.current.style.transform = `translateY(${pointer.y}px)`;
                cursorYRef.current.style.opacity = '1';
            }

            if (statusRef.current && !statusRef.current.dataset.busy) {
                statusRef.current.textContent = `Cursor ${mmX.toFixed(0)}, ${mmY.toFixed(0)} mm`;
            }
        },
        [],
    );

    const hideCursor = useCallback(() => {
        if (cursorXRef.current) {
            cursorXRef.current.style.opacity = '0';
        }

        if (cursorYRef.current) {
            cursorYRef.current.style.opacity = '0';
        }
    }, []);

    // ── Text editing in place ─────────────────────────────────────────────────
    const editing = shown.find(
        (el) => el.id === editingId && el.type === 'text',
    ) as TextElement | undefined;

    // ── Colours ───────────────────────────────────────────────────────────────
    const ink = inkFor(shirtColor);
    const bleed = mixColor(
        shirtColor,
        ink === '#111111' ? '#ffffff' : '#000000',
        0.14,
    );
    const { resolvedAppearance } = useAppearance();
    const table = tableFor(shirtColor, resolvedAppearance === 'dark');
    const hit = 9 / scale;
    const zones = useMemo(
        () =>
            zonesFor(panel).filter(
                (zone) => showGuides || zone.id === highlightZoneId,
            ),
        [showGuides, highlightZoneId, panel],
    );
    const outlinePath = useMemo(
        () =>
            typeof Path2D === 'undefined' ? null : new Path2D(panel.outline),
        [panel.outline],
    );
    const stretchAnchors =
        selected?.type === 'text'
            ? [
                  'top-left',
                  'top-right',
                  'bottom-left',
                  'bottom-right',
                  'middle-left',
                  'middle-right',
              ]
            : selected?.type === 'line'
              ? ['middle-left', 'middle-right']
              : [
                    'top-left',
                    'top-center',
                    'top-right',
                    'middle-left',
                    'middle-right',
                    'bottom-left',
                    'bottom-center',
                    'bottom-right',
                ];
    // Handles are as big as a fingertip on a phone, so a small layer keeps only those that do not touch.
    const crowded = (length = 0) => TOUCH && length * scale < 70;
    const anchors =
        selected?.type === 'line' ||
        !(crowded(selected?.width) || crowded(selected?.height))
            ? stretchAnchors
            : crowded(selected?.width) && crowded(selected?.height)
              ? ['bottom-right']
              : ['top-left', 'bottom-right'];
    const keepRatio =
        selected?.type === 'image' ||
        selected?.type === 'sticker' ||
        selected?.type === 'text' ||
        (selected?.type === 'shape' &&
            (selected.shapeType === 'circle' || selected.shapeType === 'star'));

    return (
        <div
            className="relative flex h-full min-h-0 w-full flex-1 flex-col"
            style={{ background: table.bg }}
        >
            <div
                ref={hostRef}
                className="canvas-viewport relative min-h-0 flex-1 touch-pan-x touch-pan-y overflow-auto"
                onMouseDown={dragPan}
                onScroll={underCentre}
                style={{
                    backgroundImage: `radial-gradient(${table.dot} 1px, transparent 1px)`,
                    backgroundSize: '18px 18px',
                    cursor: panMode ? 'grab' : 'default',
                }}
            >
                {/* As wide as the zoomed piece, or its left side would be out of reach. */}
                <div
                    className="flex min-h-full w-max min-w-full items-center justify-center"
                    style={{ padding: PAD }}
                >
                    <div
                        ref={sheetRef}
                        style={{
                            display: 'grid',
                            gridTemplateColumns: `${RULER}px ${stageWidth}px`,
                            gridTemplateRows: `${RULER}px ${stageHeight}px`,
                            flex: 'none',
                        }}
                    >
                        <div />
                        <MmRuler
                            table={table}
                            axis="x"
                            lengthMm={panel.widthMm}
                            scale={scale}
                            markerRef={cursorXRef}
                        />
                        <MmRuler
                            table={table}
                            axis="y"
                            lengthMm={panel.heightMm}
                            scale={scale}
                            markerRef={cursorYRef}
                        />

                        <div
                            style={{
                                position: 'relative',
                                width: stageWidth,
                                height: stageHeight,
                                boxShadow: `0 14px 40px ${table.shadow}`,
                            }}
                        >
                            <Stage
                                ref={stageRef}
                                width={stageWidth}
                                height={stageHeight}
                                scaleX={scale}
                                scaleY={scale}
                                onMouseDown={deselect}
                                onTap={deselect}
                                onMouseMove={trackPointer}
                                onMouseLeave={hideCursor}
                            >
                                <Layer>
                                    <Rect
                                        name="artboard"
                                        preventDefault={false}
                                        width={panel.widthMm}
                                        height={panel.heightMm}
                                        fill={bleed}
                                        stroke="#ef4444"
                                        strokeWidth={1}
                                        strokeScaleEnabled={false}
                                    />
                                    <Path
                                        name="garment"
                                        preventDefault={false}
                                        data={panel.outline}
                                        fill={shirtColor}
                                        stroke={ink}
                                        strokeWidth={1.4}
                                        strokeScaleEnabled={false}
                                        shadowColor="#000000"
                                        shadowBlur={14}
                                        shadowOpacity={0.35}
                                        shadowForStrokeEnabled={false}
                                    />
                                    {background && (
                                        <Shape
                                            listening={false}
                                            sceneFunc={(context) => {
                                                const native = (
                                                    context as unknown as {
                                                        _context: CanvasRenderingContext2D;
                                                    }
                                                )._context;
                                                native.save();
                                                native.beginPath();
                                                native.rect(
                                                    0,
                                                    0,
                                                    panel.widthMm,
                                                    panel.heightMm,
                                                );
                                                native.clip();
                                                paintBackground(
                                                    native,
                                                    background,
                                                    panel,
                                                    shirtColor,
                                                );
                                                native.restore();
                                            }}
                                        />
                                    )}
                                    <Rect
                                        x={panel.safeMm}
                                        y={panel.safeMm}
                                        width={Math.max(
                                            0,
                                            panel.widthMm - panel.safeMm * 2,
                                        )}
                                        height={Math.max(
                                            0,
                                            panel.heightMm - panel.safeMm * 2,
                                        )}
                                        stroke="#38bdf8"
                                        strokeWidth={1}
                                        strokeScaleEnabled={false}
                                        dash={[5, 4]}
                                        opacity={0.7}
                                        listening={false}
                                    />
                                    <Line
                                        points={[
                                            panel.widthMm / 2,
                                            0,
                                            panel.widthMm / 2,
                                            panel.heightMm,
                                        ]}
                                        stroke={ink}
                                        strokeWidth={1}
                                        strokeScaleEnabled={false}
                                        dash={[2, 7]}
                                        opacity={0.35}
                                        listening={false}
                                    />
                                    {showGrid && (
                                        <GridLines panel={panel} ink={ink} />
                                    )}
                                </Layer>

                                <Layer ref={contentLayerRef}>
                                    {shown.map((el) => {
                                        const hidden = editingId === el.id;

                                        if (el.type === 'text') {
                                            return (
                                                <TextNode
                                                    key={el.id}
                                                    el={el as TextElement}
                                                    handlers={handlers}
                                                    hidden={hidden}
                                                />
                                            );
                                        }

                                        if (el.type === 'image') {
                                            return (
                                                <ImageNode
                                                    key={el.id}
                                                    el={el as ImageElement}
                                                    handlers={handlers}
                                                />
                                            );
                                        }

                                        if (el.type === 'sticker') {
                                            return (
                                                <StickerNode
                                                    key={el.id}
                                                    el={el as StickerElement}
                                                    handlers={handlers}
                                                />
                                            );
                                        }

                                        if (el.type === 'line') {
                                            return (
                                                <LineNode
                                                    key={el.id}
                                                    el={el as LineElement}
                                                    handlers={handlers}
                                                    hitWidth={hit}
                                                />
                                            );
                                        }

                                        return (
                                            <ShapeNode
                                                key={el.id}
                                                el={el as ShapeElement}
                                                handlers={handlers}
                                            />
                                        );
                                    })}

                                    <Transformer
                                        ref={transformerRef}
                                        rotateEnabled
                                        rotationSnaps={ANGLE_SNAPS}
                                        rotationSnapTolerance={4}
                                        flipEnabled={false}
                                        ignoreStroke
                                        keepRatio={keepRatio}
                                        shiftBehavior="inverted"
                                        anchorSize={TOUCH ? 15 : 9}
                                        anchorCornerRadius={TOUCH ? 8 : 2}
                                        anchorStyleFunc={
                                            TOUCH ? easyToGrab : undefined
                                        }
                                        rotateAnchorAngle={
                                            (selected?.y ?? 0) * scale <
                                            ROTATE_REACH
                                                ? 180
                                                : 0
                                        }
                                        anchorFill="#ffffff"
                                        anchorStroke="#6366f1"
                                        anchorStrokeWidth={1.5}
                                        borderStroke="#6366f1"
                                        borderStrokeWidth={1.25}
                                        padding={2}
                                        enabledAnchors={anchors}
                                        onTransformStart={() => {
                                            anchorRef.current =
                                                transformerRef.current?.getActiveAnchor() ??
                                                '';

                                            if (statusRef.current) {
                                                statusRef.current.dataset.busy =
                                                    '1';
                                            }
                                        }}
                                        onTransform={() => {
                                            const node =
                                                transformerRef.current?.nodes()[0];

                                            if (node && selected) {
                                                readout(node, selected);
                                            }
                                        }}
                                        boundBoxFunc={(oldBox, newBox) =>
                                            Math.abs(newBox.width) < 8 ||
                                            Math.abs(newBox.height) < 8
                                                ? oldBox
                                                : newBox
                                        }
                                    />
                                </Layer>

                                <Layer listening={false}>
                                    {showCutPreview && outlinePath && (
                                        <Shape
                                            listening={false}
                                            sceneFunc={(context) => {
                                                const native = (
                                                    context as unknown as {
                                                        _context: CanvasRenderingContext2D;
                                                    }
                                                )._context;
                                                const mask = new Path2D();
                                                mask.rect(
                                                    -4000,
                                                    -4000,
                                                    panel.widthMm + 8000,
                                                    panel.heightMm + 8000,
                                                );
                                                mask.addPath(outlinePath);
                                                native.fillStyle = table.dim;
                                                native.fill(mask, 'evenodd');
                                            }}
                                        />
                                    )}
                                    <Path
                                        data={panel.outline}
                                        stroke={ink}
                                        strokeWidth={1.4}
                                        strokeScaleEnabled={false}
                                        listening={false}
                                        opacity={0.9}
                                    />
                                    <PieceHints
                                        panel={panel}
                                        ink={ink}
                                        scale={scale}
                                    />
                                    {zones.map((zone) => (
                                        <ZoneMark
                                            key={zone.id}
                                            zone={zone}
                                            scale={scale}
                                            strong={zone.id === highlightZoneId}
                                        />
                                    ))}
                                </Layer>

                                <Layer ref={guideLayerRef} listening={false} />
                            </Stage>

                            {editing && (
                                <TextEditor
                                    el={editing}
                                    scale={scale}
                                    onCommit={(value) => {
                                        setEditingId(null);

                                        if (value !== editing.text) {
                                            onUpdateCommit(editing.id, {
                                                text: value,
                                            } as Partial<TextElement>);
                                        }
                                    }}
                                    onCancel={() => setEditingId(null)}
                                />
                            )}
                        </div>
                    </div>
                </div>

                {panMode && (
                    <div
                        className="absolute inset-0 z-10"
                        style={{ cursor: 'grab' }}
                        onMouseDown={dragPan}
                    />
                )}
            </div>

            <div className="pointer-events-none absolute bottom-2 left-3 flex items-center gap-2 rounded-md bg-card/85 px-2 py-1 text-[11px] text-muted-foreground shadow-sm">
                <span className="font-semibold text-foreground">
                    {panel.label}
                </span>
                <span>
                    {panel.widthMm} × {panel.heightMm} mm
                </span>
                <span ref={statusRef} className="hidden font-mono sm:inline" />
            </div>
        </div>
    );
}

// ── Overlays ─────────────────────────────────────────────────────────────────

function GridLines({ panel, ink }: { panel: Panel; ink: string }) {
    const columns = Math.floor(panel.widthMm / 20) + 1;
    const rows = Math.floor(panel.heightMm / 20) + 1;

    return (
        <>
            {Array.from({ length: rows }).map((_, index) => (
                <Line
                    key={`h-${index}`}
                    points={[0, index * 20, panel.widthMm, index * 20]}
                    stroke={ink}
                    strokeWidth={0.5}
                    strokeScaleEnabled={false}
                    opacity={index % 5 === 0 ? 0.28 : 0.13}
                    listening={false}
                />
            ))}
            {Array.from({ length: columns }).map((_, index) => (
                <Line
                    key={`v-${index}`}
                    points={[index * 20, 0, index * 20, panel.heightMm]}
                    stroke={ink}
                    strokeWidth={0.5}
                    strokeScaleEnabled={false}
                    opacity={index % 5 === 0 ? 0.28 : 0.13}
                    listening={false}
                />
            ))}
        </>
    );
}

function ZoneMark({
    zone,
    scale,
    strong,
}: {
    zone: {
        id: string;
        label: string;
        x: number;
        y: number;
        width: number;
        height: number;
    };
    scale: number;
    strong: boolean;
}) {
    const size = 10 / scale;

    return (
        <>
            <Rect
                x={zone.x}
                y={zone.y}
                width={zone.width}
                height={zone.height}
                stroke="#2dd4bf"
                strokeWidth={strong ? 2 : 1}
                strokeScaleEnabled={false}
                dash={[3, 4]}
                fill={strong ? 'rgba(45,212,191,0.14)' : undefined}
                opacity={strong ? 1 : 0.6}
                listening={false}
            />
            <Text
                x={zone.x + 3 / scale}
                y={zone.y + zone.height - 13 / scale}
                text={zone.label}
                fontSize={size}
                fontFamily="Inter, Arial, sans-serif"
                fontStyle="bold"
                fill="#5eead4"
                listening={false}
            />
        </>
    );
}

const SLEEVE_TOP = 'SHOULDER (TOP)';

/** Small orientation labels so a sleeve or a back panel is never a blank rectangle. */
function PieceHints({
    panel,
    ink,
    scale,
}: {
    panel: Panel;
    ink: string;
    scale: number;
}) {
    const size = 9.5 / scale;
    // The top of a sleeve is a point, so its label goes down to where the piece is wide enough for it.
    const half =
        panel.id === 'sleeve_left' || panel.id === 'sleeve_right'
            ? SLEEVE_TOP.length * size * 0.35
            : 0;
    const top = useMemo(() => firstInsideY(panel, half), [panel, half]);
    const label = (text: string, y: number) => (
        <Text
            key={text}
            x={panel.widthMm / 2 - 120}
            y={y}
            width={240}
            align="center"
            text={text}
            fontSize={size}
            fontFamily="Inter, Arial, sans-serif"
            fontStyle="bold"
            fill={ink}
            opacity={0.5}
            listening={false}
        />
    );

    if (panel.id === 'front' || panel.id === 'back') {
        return (
            <>
                {label(panel.id === 'front' ? 'NECK' : 'BACK NECK', top + 10)}
                {label('HEM', panel.heightMm - 16 / scale - 6)}
            </>
        );
    }

    if (panel.id === 'collar') {
        return label('OUTER EDGE', top + 8);
    }

    return (
        <>
            {label(SLEEVE_TOP, top + 10)}
            {label('CUFF HEM', panel.heightMm - 16 / scale - 6)}
        </>
    );
}

/** The first millimetre down the piece where its middle, and this much to both sides, is inside the cut outline. */
function firstInsideY(panel: Panel, half: number): number {
    if (typeof document === 'undefined' || typeof Path2D === 'undefined') {
        return 0;
    }

    const context = document.createElement('canvas').getContext('2d');

    if (!context) {
        return 0;
    }

    const path = new Path2D(panel.outline);

    for (let y = 0; y < panel.heightMm; y += 1) {
        if (
            context.isPointInPath(path, panel.widthMm / 2 - half, y) &&
            context.isPointInPath(path, panel.widthMm / 2 + half, y)
        ) {
            return y;
        }
    }

    return 0;
}

function TextEditor({
    el,
    scale,
    onCommit,
    onCancel,
}: {
    el: TextElement;
    scale: number;
    onCommit: (value: string) => void;
    onCancel: () => void;
}) {
    const ref = useRef<HTMLTextAreaElement>(null);
    const layout = layoutText(el);
    const finished = useRef(false);

    useEffect(() => {
        ref.current?.focus();
        ref.current?.select();
    }, []);

    const finish = (value: string | null) => {
        if (finished.current) {
            return;
        }

        finished.current = true;

        if (value === null) {
            onCancel();
        } else {
            onCommit(value);
        }
    };

    return (
        <textarea
            ref={ref}
            defaultValue={el.text}
            spellCheck={false}
            onBlur={(event) => finish(event.target.value)}
            onKeyDown={(event) => {
                event.stopPropagation();

                if (event.key === 'Escape') {
                    finish(null);
                } else if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    finish(event.currentTarget.value);
                }
            }}
            style={{
                position: 'absolute',
                left: el.x * scale,
                top: el.y * scale,
                width: Math.max(el.width * scale, 120),
                minHeight: layout.height * scale,
                transform: `rotate(${el.rotation || 0}deg)`,
                transformOrigin: 'center center',
                font: `${el.fontStyle === 'italic' ? 'italic ' : ''}${el.fontWeight === 'bold' ? 700 : 400} ${layout.fontSize * scale}px/${el.lineHeight || 1.2} ${fontStack(el.fontFamily)}`,
                letterSpacing: (el.letterSpacing || 0) * scale,
                textAlign: el.align,
                color: el.fill,
                background: 'rgba(128,128,128,0.18)',
                border: '1px dashed #6366f1',
                outline: 'none',
                resize: 'none',
                overflow: 'hidden',
                padding: 0,
                margin: 0,
                zIndex: 20,
            }}
        />
    );
}

// ── Rulers ───────────────────────────────────────────────────────────────────

function MmRuler({
    table,
    axis,
    lengthMm,
    scale,
    markerRef,
}: {
    table: Table;
    axis: 'x' | 'y';
    lengthMm: number;
    scale: number;
    markerRef: React.RefObject<HTMLDivElement | null>;
}) {
    const px = lengthMm * scale;
    const steps = [10, 20, 50, 100, 200];
    const major = steps.find((step) => step * scale >= 54) ?? 200;
    const minor = major / 5;
    const showMinor = minor * scale >= 5;
    const horizontal = axis === 'x';
    const marks: Array<{ at: number; major: boolean }> = [];

    for (
        let mark = 0;
        mark <= lengthMm + 0.001;
        mark += showMinor ? minor : major
    ) {
        marks.push({
            at: mark,
            major: Math.abs(mark / major - Math.round(mark / major)) < 0.001,
        });
    }

    return (
        <div
            style={{
                position: 'relative',
                width: horizontal ? px : RULER,
                height: horizontal ? RULER : px,
                overflow: 'hidden',
                background: table.rulerBg,
                borderBottom: horizontal
                    ? `1px solid ${table.rulerLine}`
                    : undefined,
                borderRight: horizontal
                    ? undefined
                    : `1px solid ${table.rulerLine}`,
            }}
        >
            <svg
                width={horizontal ? px : RULER}
                height={horizontal ? RULER : px}
                style={{ position: 'absolute', inset: 0 }}
            >
                {marks.map(({ at, major: isMajor }) => {
                    const p = at * scale;
                    const len = isMajor ? 9 : 4;

                    return horizontal ? (
                        <g key={at}>
                            <line
                                x1={p}
                                x2={p}
                                y1={RULER - len}
                                y2={RULER}
                                stroke={table.rulerLine}
                                strokeWidth={1}
                            />
                            {isMajor && (
                                <text
                                    x={p + 3}
                                    y={RULER - 11}
                                    fontSize={9}
                                    fill={table.rulerText}
                                    fontFamily="Inter, sans-serif"
                                >
                                    {Math.round(at)}
                                </text>
                            )}
                        </g>
                    ) : (
                        <g key={at}>
                            <line
                                y1={p}
                                y2={p}
                                x1={RULER - len}
                                x2={RULER}
                                stroke={table.rulerLine}
                                strokeWidth={1}
                            />
                            {isMajor && at > 0 && (
                                <text
                                    x={RULER - 11}
                                    y={p + 3}
                                    fontSize={9}
                                    fill={table.rulerText}
                                    fontFamily="Instrument Sans, Inter, sans-serif"
                                    textAnchor="middle"
                                    transform={`rotate(-90 ${RULER - 11} ${p + 3})`}
                                >
                                    {Math.round(at)}
                                </text>
                            )}
                        </g>
                    );
                })}
            </svg>
            <div
                ref={markerRef}
                style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    width: horizontal ? 1 : RULER,
                    height: horizontal ? RULER : 1,
                    background: '#f43f5e',
                    opacity: 0,
                    pointerEvents: 'none',
                }}
            />
        </div>
    );
}

// ── Colour helpers ───────────────────────────────────────────────────────────

function luma(hex: string): number {
    const [red, green, blue] = hexToRgb(hex);

    return (red * 299 + green * 587 + blue * 114) / 1000;
}

function inkFor(hex: string): string {
    return luma(hex) > 150 ? '#111111' : '#f8fafc';
}

type Table = {
    bg: string;
    dot: string;
    shadow: string;
    dim: string;
    rulerBg: string;
    rulerLine: string;
    rulerText: string;
};

/**
 * The cutting table the piece lies on. It follows the site theme, and it is lighter behind a dark
 * shirt and darker behind a pale one so the garment always stands off the table.
 */
function tableFor(hex: string, dark: boolean): Table {
    const value = luma(hex);
    const paleShirt = value >= 120;
    const bg = dark
        ? paleShirt
            ? '#0e182d'
            : '#3a4d78'
        : paleShirt
          ? '#c9bfa7'
          : '#ece6d6';
    const lines = dark
        ? { dot: 'rgba(239,235,223,0.14)', rulerText: '#b5bccb' }
        : { dot: 'rgba(27,36,56,0.16)', rulerText: '#3a4258' };

    return {
        bg,
        dot: lines.dot,
        shadow: dark ? 'rgba(2,6,16,0.55)' : 'rgba(60,45,15,0.32)',
        dim: hexToRgba(bg, 0.94),
        rulerBg: dark ? '#0f1a31' : '#f6f1e4',
        rulerLine: dark ? '#6b7898' : '#8a8472',
        rulerText: lines.rulerText,
    };
}

function hexToRgba(hex: string, alpha: number): string {
    const [r, g, b] = hexToRgb(hex);

    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function mixColor(base: string, toward: string, amount: number): string {
    const [br, bg, bb] = hexToRgb(base);
    const [tr, tg, tb] = hexToRgb(toward);

    return rgbToHex(
        br + (tr - br) * amount,
        bg + (tg - bg) * amount,
        bb + (tb - bb) * amount,
    );
}

function hexToRgb(hex: string): [number, number, number] {
    const clean = (hex || '#000000').replace('#', '');
    const full =
        clean.length === 3
            ? clean
                  .split('')
                  .map((c) => c + c)
                  .join('')
            : clean;
    const r = parseInt(full.substring(0, 2), 16) || 0;
    const g = parseInt(full.substring(2, 4), 16) || 0;
    const b = parseInt(full.substring(4, 6), 16) || 0;

    return [r, g, b];
}

function rgbToHex(r: number, g: number, b: number): string {
    return (
        '#' +
        [r, g, b]
            .map((v) =>
                Math.max(0, Math.min(255, Math.round(v)))
                    .toString(16)
                    .padStart(2, '0'),
            )
            .join('')
    );
}
