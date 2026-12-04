import {
    Component,
    useEffect,
    useImperativeHandle,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode, Ref } from 'react';
import { ATLAS_SIZE } from '@/components/apparel/ShirtModel';
import type { PixelRect } from '@/components/apparel/ShirtModel';
import ShirtViewer from '@/components/apparel/ShirtViewer';
import {
    loadGarmentTemplate,
    panelById,
    panelFit,
    sampleOutline,
} from '@/lib/garment-template';
import type { GarmentTemplate, PanelId } from '@/lib/garment-template';
import {
    emptyDesign,
    normalizeDesign,
    placementOf,
    toSheetEdit,
} from '@/lib/production-doc';
import type { PanelPush, ProductionDesign } from '@/lib/production-doc';
import {
    averageColor,
    exportProductionFiles,
    renderPlacedPanel,
} from '@/lib/production-export';
import type { ProductionFiles } from '@/lib/production-export';
import { REST_PLACEMENT } from '@/lib/sheet-edit';
import type { Placement } from '@/lib/sheet-edit';
import { measurePlacedSheet, paintTemplate } from '@/lib/sheet-paint';

export const GARMENTS: { path: string; label: string }[] = [
    { path: '/models/polo.glb', label: 'Polo' },
    { path: '/models/collared_retro.glb', label: 'Collared retro' },
    { path: '/models/collarless_short.glb', label: 'Collarless short' },
    { path: '/models/collarless_long.glb', label: 'Collarless long' },
    { path: '/models/vneck_jersey.glb', label: 'V-neck jersey' },
    { path: '/models/muslimah_long.glb', label: 'Muslimah' },
    { path: '/models/mens_t_shirt.glb', label: 'Mens t-shirt' },
];

const FROZEN_FIT = {
    crop: false,
    scaleX: 1,
    scaleY: 1,
    offsetX: 0,
    offsetY: 0,
};

type Drag = {
    panel: PanelId;
    x: number;
    y: number;
    panX: number;
    panY: number;
};

type PushDrag = {
    panel: PanelId;
    x: number;
    y: number;
    dx: number;
    dy: number;
    clientX: number;
    clientY: number;
};

export type SheetEditorHandle = {
    exportFiles: () => Promise<ProductionFiles>;
};

type Props = {
    ref?: Ref<SheetEditorHandle>;
    source: Blob | string;
    fileName?: string | null;
    modelPath: string;
    trimColor: string;
    color?: string;
    initialEdit?: unknown;
    allowModelPick?: boolean;
    onModelPath?: (path: string) => void;
    onTrimColor: (color: string) => void;
    onEdit?: (design: ProductionDesign) => void;
};

export default function SheetEditor({
    ref,
    source,
    fileName,
    modelPath,
    trimColor,
    color = '#ffffff',
    initialEdit = null,
    allowModelPick = false,
    onModelPath,
    onTrimColor,
    onEdit,
}: Props) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const panelRef = useRef<HTMLCanvasElement>(null);
    const frameRef = useRef<HTMLDivElement>(null);
    const imageRef = useRef<HTMLImageElement | null>(null);
    const dragRef = useRef<Drag | null>(null);
    const pushRef = useRef<PushDrag | null>(null);
    const initialRef = useRef(initialEdit);
    const onEditRef = useRef(onEdit);
    const boxesRef = useRef<{ left: PixelRect; right: PixelRect } | null>(null);
    const designRef = useRef<ProductionDesign>(emptyDesign(modelPath));
    const templateRef = useRef<GarmentTemplate | null>(null);
    const [design, setDesign] = useState<ProductionDesign>(() =>
        normalizeDesign(initialEdit, modelPath),
    );
    const [selected, setSelected] = useState<PanelId>('front');
    const [boxes, setBoxes] = useState<{
        left: PixelRect;
        right: PixelRect;
    } | null>(null);
    const [template, setTemplate] = useState<GarmentTemplate | null>(null);
    const [anchors, setAnchors] = useState<
        Array<{ panel: PanelId; x: number; y: number }>
    >([]);
    const [templateUrl, setTemplateUrl] = useState<string | null>(null);
    const [shirtUrl, setShirtUrl] = useState<string | null>(null);
    const [mapSleeves, setMapSleeves] = useState(false);
    const [collarUrl, setCollarUrl] = useState<string | null>(null);
    const [sleeveTint, setSleeveTint] = useState<{
        left: string;
        right: string;
    } | null>(null);
    const [ready, setReady] = useState(false);
    const [patternError, setPatternError] = useState<string | null>(null);
    const seenModel = useRef(modelPath);
    const modelRef = useRef(modelPath);

    // Handlers read the latest props through these refs. They are updated after each render, before any event can fire.
    useLayoutEffect(() => {
        modelRef.current = modelPath;
        initialRef.current = initialEdit;
        onEditRef.current = onEdit;
        boxesRef.current = boxes;
        designRef.current = design;
        templateRef.current = template;
    });

    useImperativeHandle(ref, () => ({
        exportFiles: () => {
            const image = imageRef.current;
            const measured = boxesRef.current;
            const pattern = templateRef.current;

            if (!image || !measured || !pattern) {
                return Promise.reject(
                    new Error('The picture is still loading.'),
                );
            }

            return exportProductionFiles(
                image,
                measured,
                designRef.current,
                pattern,
            );
        },
    }));

    useEffect(() => {
        let cancelled = false;
        let objectUrl: string | null = null;
        const url =
            source instanceof Blob ? URL.createObjectURL(source) : source;

        if (source instanceof Blob) {
            objectUrl = url;
        }

        // Starting a new load: the picture is not ready until it arrives.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setReady(false);
        const image = new Image();
        image.onload = () => {
            if (cancelled) {
                return;
            }

            imageRef.current = image;
            setDesign(
                normalizeDesign(
                    initialRef.current ?? emptyDesign(modelRef.current),
                    modelRef.current,
                ),
            );
            setReady(true);
        };
        image.src = url;

        return () => {
            cancelled = true;

            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
            }
        };
    }, [source]);

    useEffect(() => {
        let cancelled = false;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- a new pattern is loading, so the last error no longer applies
        setPatternError(null);
        void loadGarmentTemplate(modelPath)
            .then((next) => {
                if (!cancelled) {
                    setTemplate(next);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setPatternError('The garment pattern could not be loaded.');
                }
            });

        return () => {
            cancelled = true;
        };
    }, [modelPath]);

    useEffect(() => {
        if (!template) {
            return;
        }

        // eslint-disable-next-line react-hooks/set-state-in-effect -- the design follows the pattern that was just loaded
        setDesign((current) => {
            const panels = { ...current.panels };
            let changed =
                current.garment !== template.modelPath ||
                current.size !== template.size;

            for (const panel of template.panels) {
                if (!panels[panel.id]) {
                    panels[panel.id] = { ...REST_PLACEMENT };
                    changed = true;
                }
            }

            if (!changed) {
                return current;
            }

            return {
                ...current,
                garment: template.modelPath,
                size: template.size,
                panels,
            };
        });
        setAnchors(anchorsFor(template));
    }, [template]);

    useEffect(() => {
        const image = imageRef.current;

        if (!image || !ready) {
            return;
        }

        setBoxes(measurePlacedSheet(image, design.crop));
    }, [design.crop, ready, source]);

    useEffect(() => {
        if (seenModel.current === modelPath) {
            return;
        }

        seenModel.current = modelPath;
        setDesign((current) => ({
            ...current,
            garment: modelPath,
            pushes: [],
        }));
        setSelected('front');
    }, [modelPath]);

    useEffect(() => {
        const canvas = canvasRef.current;
        const image = imageRef.current;

        if (!canvas || !image || !boxes) {
            return;
        }

        const context = canvas.getContext('2d');

        if (!context) {
            return;
        }

        paintTemplate(context, image, boxes, toSheetEdit(design), ATLAS_SIZE);
        setTemplateUrl(canvas.toDataURL('image/png'));

        const leftPanel = template ? panelById(template, 'sleeve_left') : null;
        const rightPanel = template
            ? panelById(template, 'sleeve_right')
            : null;

        if (!leftPanel && !rightPanel) {
            setShirtUrl(null);
            setMapSleeves(false);

            return;
        }

        const shirt = document.createElement('canvas');
        shirt.width = ATLAS_SIZE;
        shirt.height = ATLAS_SIZE;
        const shirtContext = shirt.getContext('2d');

        if (!shirtContext) {
            return;
        }

        const half = ATLAS_SIZE / 2;
        shirtContext.fillStyle = '#ffffff';
        shirtContext.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
        shirtContext.drawImage(canvas, 0, 0, ATLAS_SIZE, half);
        const leftPlacement = placementOf(design, 'sleeve_left');
        const rightPlacement = design.panels.sleeve_right
            ? placementOf(design, 'sleeve_right')
            : leftPlacement;

        if (leftPanel) {
            shirtContext.drawImage(
                renderPlacedPanel(image, leftPanel, leftPlacement, half),
                0,
                half,
                half,
                half,
            );
        }

        const rightSource = rightPanel ?? leftPanel;

        if (rightSource) {
            shirtContext.drawImage(
                renderPlacedPanel(
                    image,
                    rightSource,
                    rightPanel ? rightPlacement : leftPlacement,
                    half,
                ),
                half,
                half,
                half,
                half,
            );
        }

        setShirtUrl(shirt.toDataURL('image/png'));
        setMapSleeves(true);
    }, [boxes, design, template]);

    useEffect(() => {
        const image = imageRef.current;
        const canvas = panelRef.current;
        const panel = template ? panelById(template, selected) : null;

        if (
            !image ||
            !canvas ||
            !panel ||
            panel.preview.target === 'atlasLeft' ||
            panel.preview.target === 'atlasRight'
        ) {
            return;
        }

        const rendered = renderPlacedPanel(
            image,
            panel,
            placementOf(design, panel.id),
            720,
        );
        canvas.width = rendered.width;
        canvas.height = rendered.height;
        canvas.getContext('2d')?.drawImage(rendered, 0, 0);
    }, [design, ready, selected, template]);

    useEffect(() => {
        const image = imageRef.current;

        if (!image || !template || !ready) {
            setCollarUrl(null);
            setSleeveTint(null);

            return;
        }

        const collar = panelById(template, 'collar');
        setCollarUrl(
            collar
                ? renderPlacedPanel(
                      image,
                      collar,
                      placementOf(design, 'collar'),
                      512,
                  ).toDataURL('image/png')
                : null,
        );
        const left = panelById(template, 'sleeve_left');
        const right = panelById(template, 'sleeve_right');
        setSleeveTint(
            left && right
                ? {
                      left: averageColor(
                          renderPlacedPanel(
                              image,
                              left,
                              placementOf(design, 'sleeve_left'),
                              96,
                          ),
                      ),
                      right: averageColor(
                          renderPlacedPanel(
                              image,
                              right,
                              placementOf(design, 'sleeve_right'),
                              96,
                          ),
                      ),
                  }
                : null,
        );
    }, [design, ready, template]);

    useEffect(() => {
        if (!ready) {
            return;
        }

        onEditRef.current?.(design);
    }, [ready, design]);

    const placement = placementOf(design, selected);
    const selectedPanel = template ? panelById(template, selected) : null;
    const showPiece =
        selectedPanel !== null &&
        selectedPanel.preview.target !== 'atlasLeft' &&
        selectedPanel.preview.target !== 'atlasRight';

    const setPlacement = (next: Placement) => {
        setDesign((current) => ({
            ...current,
            panels: { ...current.panels, [selected]: next },
        }));
    };

    const pushFor = (anchor: {
        panel: PanelId;
        x: number;
        y: number;
    }): PanelPush => {
        let best: PanelPush | null = null;
        let bestDistance = 0.03;

        for (const push of design.pushes) {
            if (push.panel !== anchor.panel) {
                continue;
            }

            const distance = Math.hypot(push.x - anchor.x, push.y - anchor.y);

            if (distance <= bestDistance) {
                best = push;
                bestDistance = distance;
            }
        }

        return (
            best ?? {
                panel: anchor.panel,
                x: anchor.x,
                y: anchor.y,
                dx: 0,
                dy: 0,
            }
        );
    };

    const pointerPanel = (
        event: ReactPointerEvent<HTMLCanvasElement>,
    ): PanelId => {
        const bounds = event.currentTarget.getBoundingClientRect();

        return event.clientX - bounds.left < bounds.width / 2
            ? 'front'
            : 'back';
    };

    const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
        const panel = pointerPanel(event);
        const current = placementOf(design, panel);
        setSelected(panel);
        dragRef.current = {
            panel,
            x: event.clientX,
            y: event.clientY,
            panX: current.panX,
            panY: current.panY,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
        const drag = dragRef.current;

        if (!drag) {
            return;
        }

        movePlacement(event, drag, setDesign);
    };

    const onPointerUp = () => {
        dragRef.current = null;
    };

    const onPieceDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
        const current = placementOf(design, selected);
        dragRef.current = {
            panel: selected,
            x: event.clientX,
            y: event.clientY,
            panX: current.panX,
            panY: current.panY,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
    };

    const onHandleDown = (
        event: ReactPointerEvent<SVGCircleElement>,
        anchor: { panel: PanelId; x: number; y: number },
    ) => {
        event.preventDefault();
        event.stopPropagation();
        const current = pushFor(anchor);
        setSelected(anchor.panel);
        pushRef.current = {
            panel: anchor.panel,
            x: anchor.x,
            y: anchor.y,
            dx: current.dx,
            dy: current.dy,
            clientX: event.clientX,
            clientY: event.clientY,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
    };

    const onHandleMove = (event: ReactPointerEvent<SVGCircleElement>) => {
        const drag = pushRef.current;
        const bounds = frameRef.current?.getBoundingClientRect();

        if (!drag || !bounds || bounds.width === 0 || bounds.height === 0) {
            return;
        }

        const dx = clamp(
            drag.dx + (event.clientX - drag.clientX) / bounds.width,
            -0.2,
            0.2,
        );
        const dy = clamp(
            drag.dy + (event.clientY - drag.clientY) / bounds.height,
            -0.2,
            0.2,
        );
        setDesign((current) => ({
            ...current,
            pushes: [
                ...current.pushes.filter(
                    (push) =>
                        push.panel !== drag.panel ||
                        Math.hypot(push.x - drag.x, push.y - drag.y) > 0.03,
                ),
                { panel: drag.panel, x: drag.x, y: drag.y, dx, dy },
            ],
        }));
    };

    const onHandleUp = () => {
        pushRef.current = null;
    };

    return (
        <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
                {allowModelPick && (
                    <label className="block text-sm">
                        <span className="mb-1 block text-foreground">
                            Garment
                        </span>
                        <select
                            value={modelPath}
                            onChange={(event) =>
                                onModelPath?.(event.target.value)
                            }
                            className="w-full border border-border bg-background px-3 py-2 text-sm text-foreground"
                        >
                            {GARMENTS.map((model) => (
                                <option key={model.path} value={model.path}>
                                    {model.label}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <div className="text-sm">
                    <span className="mb-1 block text-foreground">Trim</span>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={() => onTrimColor('#ffffff')}
                            className={`border px-3 py-1.5 text-sm text-foreground ${trimColor === '#ffffff' ? 'border-foreground bg-white' : 'border-border bg-muted'}`}
                        >
                            White
                        </button>
                        <button
                            type="button"
                            onClick={() => onTrimColor('#000000')}
                            className={`border px-3 py-1.5 text-sm ${trimColor === '#000000' ? 'border-foreground bg-black text-white' : 'border-border bg-neutral-800 text-white'}`}
                        >
                            Black
                        </button>
                    </div>
                </div>
                <label className="flex items-center gap-2 text-sm text-foreground">
                    <input
                        type="checkbox"
                        checked={design.crop}
                        onChange={(event) => {
                            const panels = Object.fromEntries(
                                Object.keys(design.panels).map((id) => [
                                    id,
                                    { ...REST_PLACEMENT },
                                ]),
                            ) as ProductionDesign['panels'];
                            setDesign((current) => ({
                                ...current,
                                crop: event.target.checked,
                                panels,
                                pushes: [],
                            }));
                        }}
                    />
                    Start from the drawing, not the white margin
                </label>
                <label className="block text-sm text-foreground">
                    <span className="mb-1 flex justify-between">
                        {selectedPanel
                            ? `${selectedPanel.label} scale`
                            : 'Scale'}
                        <span className="text-muted-foreground">
                            {placement.scale.toFixed(2)}
                        </span>
                    </span>
                    <input
                        type="range"
                        min={0.25}
                        max={3}
                        step={0.01}
                        value={placement.scale}
                        onChange={(event) =>
                            setPlacement({
                                ...placement,
                                scale: Number(event.target.value),
                            })
                        }
                        className="w-full"
                    />
                </label>
            </div>

            {template && (
                <div className="flex flex-wrap gap-2">
                    {template.panels.map((panel) => (
                        <button
                            key={panel.id}
                            type="button"
                            onClick={() => setSelected(panel.id)}
                            className={`border px-3 py-1.5 text-sm ${selected === panel.id ? 'border-foreground bg-foreground text-background' : 'border-border bg-background text-foreground'}`}
                        >
                            {panel.label}
                        </button>
                    ))}
                </div>
            )}
            {patternError && (
                <p className="text-sm text-red-600">{patternError}</p>
            )}
            {template?.note && (
                <p className="text-xs text-muted-foreground">
                    {template.note} Size {template.size}.
                </p>
            )}

            <div className="grid gap-4 xl:grid-cols-2">
                <section>
                    <h2 className="mb-1 text-sm font-semibold text-foreground">
                        Template{fileName ? ` · ${fileName}` : ''}
                    </h2>
                    <p className="mb-2 text-xs text-muted-foreground">
                        Left frame is the front panel. Right frame is the back
                        panel. Drag the picture. Drag a point on the pattern to
                        slide the artwork under that spot. Sleeves and the
                        collar are separate pieces below.
                    </p>
                    <div ref={frameRef} className="relative">
                        <canvas
                            ref={canvasRef}
                            width={ATLAS_SIZE}
                            height={ATLAS_SIZE}
                            aria-label="Print template"
                            className="block h-auto w-full touch-none bg-white"
                            onPointerDown={onPointerDown}
                            onPointerMove={onPointerMove}
                            onPointerUp={onPointerUp}
                            onPointerCancel={onPointerUp}
                        />
                        <svg
                            viewBox={`0 0 ${ATLAS_SIZE} ${ATLAS_SIZE}`}
                            className="pointer-events-none absolute inset-0 h-full w-full"
                        >
                            <rect
                                x={
                                    selected === 'front'
                                        ? 4
                                        : selected === 'back'
                                          ? ATLAS_SIZE / 2 + 4
                                          : -10
                                }
                                y={4}
                                width={ATLAS_SIZE / 2 - 8}
                                height={ATLAS_SIZE - 8}
                                fill="none"
                                stroke="#9a3412"
                                strokeWidth={8}
                            />
                            {template && <PatternOutline template={template} />}
                            {anchors.map((anchor) => {
                                const push = pushFor(anchor);
                                const x = anchor.x * ATLAS_SIZE;
                                const y = anchor.y * ATLAS_SIZE;

                                return (
                                    <g
                                        key={`${anchor.panel}-${anchor.x.toFixed(4)}-${anchor.y.toFixed(4)}`}
                                    >
                                        <line
                                            x1={x}
                                            y1={y}
                                            x2={x + push.dx * ATLAS_SIZE}
                                            y2={y + push.dy * ATLAS_SIZE}
                                            stroke={
                                                anchor.panel === 'front'
                                                    ? '#9a3412'
                                                    : '#1e3a8a'
                                            }
                                            strokeWidth={3}
                                        />
                                        <circle
                                            cx={x}
                                            cy={y}
                                            r={16}
                                            fill="#ffffff"
                                            stroke={
                                                anchor.panel === 'front'
                                                    ? '#9a3412'
                                                    : '#1e3a8a'
                                            }
                                            strokeWidth={4}
                                            className="cursor-grab"
                                            style={{
                                                pointerEvents: 'auto',
                                                touchAction: 'none',
                                            }}
                                            onPointerDown={(event) =>
                                                onHandleDown(event, anchor)
                                            }
                                            onPointerMove={onHandleMove}
                                            onPointerUp={onHandleUp}
                                            onPointerCancel={onHandleUp}
                                        />
                                    </g>
                                );
                            })}
                        </svg>
                    </div>
                    {showPiece && selectedPanel && (
                        <div className="mt-4 max-w-md">
                            <p className="mb-2 text-xs text-muted-foreground">
                                Drag to place the picture on the{' '}
                                {selectedPanel.label.toLowerCase()}. The outline
                                is the cut.
                            </p>
                            <div className="relative">
                                <canvas
                                    ref={panelRef}
                                    aria-label={`${selectedPanel.label} panel`}
                                    className="block h-auto w-full touch-none bg-white"
                                    onPointerDown={onPieceDown}
                                    onPointerMove={onPointerMove}
                                    onPointerUp={onPointerUp}
                                    onPointerCancel={onPointerUp}
                                />
                                <svg
                                    viewBox={`0 0 ${selectedPanel.widthMm} ${selectedPanel.heightMm}`}
                                    className="pointer-events-none absolute inset-0 h-full w-full"
                                >
                                    <path
                                        d={selectedPanel.outline}
                                        fill="none"
                                        stroke="#9a3412"
                                        strokeWidth={
                                            Math.max(
                                                selectedPanel.widthMm,
                                                selectedPanel.heightMm,
                                            ) * 0.008
                                        }
                                    />
                                </svg>
                            </div>
                        </div>
                    )}
                </section>
                <section>
                    <h2 className="mb-1 text-sm font-semibold text-foreground">
                        Shirt
                    </h2>
                    <p className="mb-2 text-xs text-muted-foreground">
                        The body reads the two frames. Each sleeve reads its own
                        piece.
                    </p>
                    {(shirtUrl ?? templateUrl) ? (
                        <ShirtBoundary>
                            <ShirtViewer
                                color={color}
                                trimColor={trimColor}
                                designUrl={shirtUrl ?? templateUrl}
                                modelPath={modelPath}
                                layout="sheet"
                                fit={FROZEN_FIT}
                                collarUrl={collarUrl}
                                sleeveTint={mapSleeves ? null : sleeveTint}
                                mapSleeves={mapSleeves}
                            />
                        </ShirtBoundary>
                    ) : null}
                </section>
            </div>
        </div>
    );
}

function ShirtBoundary({ children }: { children: ReactNode }) {
    return <ShirtBoundaryInner>{children}</ShirtBoundaryInner>;
}

class ShirtBoundaryInner extends Component<
    { children: ReactNode },
    { message: string | null }
> {
    state = { message: null as string | null };

    static getDerivedStateFromError(error: unknown) {
        const message =
            error instanceof Error
                ? error.message
                : 'The shirt preview failed.';

        return { message };
    }

    render() {
        if (this.state.message) {
            return <p className="text-sm text-red-700">{this.state.message}</p>;
        }

        return this.props.children;
    }
}

function PatternOutline({ template }: { template: GarmentTemplate }) {
    return (
        <>
            {template.panels
                .filter(
                    (panel) =>
                        panel.preview.target === 'atlasLeft' ||
                        panel.preview.target === 'atlasRight',
                )
                .map((panel) => {
                    const frameX =
                        panel.preview.target === 'atlasLeft'
                            ? 0
                            : ATLAS_SIZE / 2;
                    const fit = panelFit(
                        panel,
                        frameX,
                        0,
                        ATLAS_SIZE / 2,
                        ATLAS_SIZE,
                    );

                    return (
                        <svg
                            key={panel.id}
                            x={fit.x}
                            y={fit.y}
                            width={fit.width}
                            height={fit.height}
                            viewBox={`0 0 ${panel.widthMm} ${panel.heightMm}`}
                        >
                            <path
                                d={panel.outline}
                                fill="none"
                                stroke={
                                    panel.id === 'front' ? '#9a3412' : '#1e3a8a'
                                }
                                strokeWidth={
                                    Math.max(panel.widthMm, panel.heightMm) *
                                    0.006
                                }
                            />
                        </svg>
                    );
                })}
        </>
    );
}

function anchorsFor(
    template: GarmentTemplate,
): Array<{ panel: PanelId; x: number; y: number }> {
    const anchors: Array<{ panel: PanelId; x: number; y: number }> = [];

    for (const id of ['front', 'back'] as const) {
        const panel = panelById(template, id);

        if (!panel) {
            continue;
        }

        const frameX = id === 'front' ? 0 : ATLAS_SIZE / 2;
        const fit = panelFit(panel, frameX, 0, ATLAS_SIZE / 2, ATLAS_SIZE);

        for (const point of sampleOutline(panel, 12)) {
            anchors.push({
                panel: id,
                x: (fit.x + point.x * fit.width) / ATLAS_SIZE,
                y: (fit.y + point.y * fit.height) / ATLAS_SIZE,
            });
        }
    }

    return anchors;
}

function movePlacement(
    event: ReactPointerEvent<HTMLCanvasElement>,
    drag: Drag,
    setDesign: (
        value:
            | ProductionDesign
            | ((current: ProductionDesign) => ProductionDesign),
    ) => void,
) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const next = {
        panX:
            drag.panX + ((event.clientX - drag.x) / bounds.width) * ATLAS_SIZE,
        panY:
            drag.panY + ((event.clientY - drag.y) / bounds.height) * ATLAS_SIZE,
    };

    setDesign((current) => ({
        ...current,
        panels: {
            ...current.panels,
            [drag.panel]: { ...placementOf(current, drag.panel), ...next },
        },
    }));
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}
