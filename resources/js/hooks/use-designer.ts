import { useState, useCallback, useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { backgroundElement } from '../lib/backgrounds/recipe';
import type { BackgroundRecipe } from '../lib/backgrounds/recipe';
import { clampZoom } from '../lib/canvas-zoom';
import { inkOn, readsOn } from '../lib/contrast';
import {
    addStep,
    hasChanged,
    moveStep,
    startFrom,
} from '../lib/design-history';
import type { DesignStep } from '../lib/design-history';
import { panelById } from '../lib/garment-template';
import type { GarmentTemplate, Panel } from '../lib/garment-template';
import {
    clampIntoPanel,
    legacyToMm,
    pieceIdOf,
    safeFrame,
    toMillimetres,
} from '../lib/panel-space';
import { cleanPartColors, panelColor } from '../lib/part-colors';
import type { PartColors, PartKey } from '../lib/part-colors';
import { fitIntoZone } from '../lib/placement-zones';
import type { PlacementZone } from '../lib/placement-zones';
import { elementOnPanel } from '../lib/production-doc';
import { STARTING_CLOTH } from '../lib/studio-parts';
import { teamKitOf, withTeamKit } from '../lib/team-kit';
import type { TeamKit } from '../lib/team-kit';
import type {
    ArtOrigin,
    DesignElement,
    DesignerState,
    TextElement,
    ImageElement,
    ShapeElement,
    StickerElement,
    LineElement,
    ShapeType,
    ShirtView,
    ViewMode,
    ProductType,
    PrintZone,
} from '../types/designer';

export function generateId() {
    return `el_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/** The safe area of the piece being edited. It is null until the pattern has loaded, and nothing is placed by guesswork before then. */
function activeFrame(panelRef?: RefObject<Panel | null>) {
    return panelRef?.current ? safeFrame(panelRef.current) : null;
}

type ElementChange =
    | DesignElement[]
    | ((current: DesignElement[]) => DesignElement[]);

/** What a ready-made text style changes from the plain default. "scale" multiplies the default size. */
export type TextStyle = {
    name?: string;
    fontFamily?: string;
    fontStyle?: 'normal' | 'italic';
    fontWeight?: 'normal' | 'bold';
    letterSpacing?: number;
    scale?: number;
};

function centerIn(
    frame: { x: number; y: number; width: number; height: number },
    width: number,
    height: number,
) {
    return {
        x: frame.x + Math.max(0, (frame.width - width) / 2),
        y: frame.y + Math.max(0, (frame.height - height) / 2),
    };
}

export type StickerRecord = {
    id: string;
    name: string;
    slug: string;
    svg: string;
};

export function useDesigner(
    library: StickerRecord[] = [],
    initial?: {
        elements?: DesignElement[];
        shirtColor?: string;
        partColors?: PartColors | null;
        productType?: ProductType;
    } | null,
    panelRef?: RefObject<Panel | null>,
    templateRef?: RefObject<GarmentTemplate | null>,
) {
    const stageRef = useRef<any>(null);
    const libraryRef = useRef(library);

    useLayoutEffect(() => {
        libraryRef.current = library;
    }, [library]);

    const [state, setState] = useState<DesignerState>(() =>
        startFrom({
            elements: initial?.elements ?? [],
            selectedId: null,
            shirtColor: initial?.shirtColor ?? STARTING_CLOTH.hex,
            partColors: cleanPartColors(
                initial?.partColors,
                initial?.shirtColor ?? STARTING_CLOTH.hex,
            ),
            activeView: 'front',
            viewMode: '2d',
            productType: initial?.productType ?? 'tshirt',
            printZone: 'front',
            zoom: 1,
            panX: 0,
            panY: 0,
            showGrid: false,
            snapEnabled: true,
            live3dDataUrl: null,
        }),
    );
    const viewRef = useRef(state.activeView);

    useLayoutEffect(() => {
        viewRef.current = state.activeView;
    }, [state.activeView]);

    // ── History ──────────────────────────────────────────────────────────────
    /** The control that made the newest history step, while its drag may still be going on. */
    const lastEdit = useRef({ control: '', at: 0 });

    /**
     * Every change goes through here, so undo takes back colours as well as artwork. Dragging a slider or a
     * colour picker sends many small changes; naming the `control` keeps them as one step.
     */
    const record = useCallback(
        (
            change: (current: DesignerState) => Partial<DesignStep>,
            control = '',
        ) => {
            const now = Date.now();
            const sameDrag =
                control !== '' &&
                lastEdit.current.control === control &&
                now - lastEdit.current.at < 1200;
            lastEdit.current = { control, at: now };

            setState((prev) => addStep(prev, change(prev), sameDrag));
        },
        [],
    );

    /** Pass a function when the change follows something slow, so work done meanwhile is not lost. */
    const pushHistory = useCallback(
        (change: ElementChange, control = '') =>
            record(
                (current) => ({
                    elements:
                        typeof change === 'function'
                            ? change(current.elements)
                            : change,
                }),
                control,
            ),
        [record],
    );

    const undo = useCallback(() => {
        lastEdit.current.control = '';
        setState((prev) => moveStep(prev, -1));
    }, []);

    const redo = useCallback(() => {
        lastEdit.current.control = '';
        setState((prev) => moveStep(prev, 1));
    }, []);

    /** Change the background, add it if there is none, or remove it with null. */
    const setBackground = useCallback(
        (change: Partial<BackgroundRecipe> | null, control = '') => {
            const newId = generateId();

            pushHistory((elements) => {
                const current = elements.find(
                    (element) => element.type === 'background',
                );
                const others = elements.filter(
                    (element) => element.type !== 'background',
                );

                return change
                    ? [
                          backgroundElement(current?.id ?? newId, {
                              ...current,
                              ...change,
                          }),
                          ...others,
                      ]
                    : others;
            }, control);
        },
        [pushHistory],
    );

    // ── Add Elements ─────────────────────────────────────────────────────────
    const addText = useCallback(
        (initialText = 'YOUR TEXT HERE', style: TextStyle = {}) => {
            const frame = activeFrame(panelRef);

            if (!frame) {
                return;
            }

            const fontSize = Math.round(
                Math.min(30, Math.max(8, frame.width * 0.055)) *
                    (style.scale ?? 1),
            );
            const width = Math.min(frame.width * 0.85, 330);
            const height = fontSize * 1.2;
            const pos = centerIn(frame, width, height);
            const el: TextElement = {
                id: generateId(),
                type: 'text',
                name: style.name ?? 'Text',
                units: 'mm',
                x: pos.x,
                y: pos.y,
                width,
                height,
                rotation: 0,
                opacity: 1,
                locked: false,
                visible: true,
                scaleX: 1,
                scaleY: 1,
                text: initialText,
                fontSize,
                fontFamily: style.fontFamily ?? 'Inter',
                fontStyle: style.fontStyle ?? 'normal',
                fontWeight: style.fontWeight ?? 'bold',
                textDecoration: '',
                fill: inkOn(
                    panelColor(
                        viewRef.current,
                        state.shirtColor,
                        state.partColors,
                    ),
                ),
                align: 'center',
                letterSpacing: style.letterSpacing ?? 0.5,
                lineHeight: 1.2,
                curvature: 0,
                stroke: '',
                strokeWidth: 0,
                shadowColor: '#000000',
                shadowBlur: 0,
                shadowOffsetX: 0,
                shadowOffsetY: 0,
                textTransform: 'none',
            };
            const next = [...state.elements, { ...el, panel: viewRef.current }];
            pushHistory(next);
            setState((prev) => ({ ...prev, selectedId: el.id }));
        },
        [
            state.elements,
            state.shirtColor,
            state.partColors,
            pushHistory,
            panelRef,
        ],
    );

    /** The number is selected so it can be restyled at once. False when there is nothing to put on. */
    const addTeamKit = useCallback(
        (kit: TeamKit) => {
            const back = templateRef?.current
                ? panelById(templateRef.current, 'back')
                : null;

            if (!back) {
                return false;
            }

            const next = withTeamKit(
                state.elements,
                kit,
                back,
                inkOn(state.shirtColor),
                generateId,
            );

            pushHistory(next);
            setState((prev) => ({ ...prev, activeView: 'back' }));

            return teamKitOf(next) !== null;
        },
        [state.elements, state.shirtColor, pushHistory, templateRef],
    );

    const addShape = useCallback(
        (shapeType: ShapeType) => {
            const frame = activeFrame(panelRef);

            if (!frame) {
                return;
            }

            const size = Math.min(frame.width, frame.height) * 0.28;
            const pos = centerIn(frame, size, size);
            const el: ShapeElement = {
                id: generateId(),
                type: 'shape',
                name: shapeType.charAt(0).toUpperCase() + shapeType.slice(1),
                units: 'mm',
                x: pos.x,
                y: pos.y,
                width: size,
                height: size,
                rotation: 0,
                opacity: 1,
                locked: false,
                visible: true,
                scaleX: 1,
                scaleY: 1,
                shapeType,
                fill: '#6366f1',
                stroke: '#ffffff',
                strokeWidth: 0,
                cornerRadius: shapeType === 'rect' ? 2 : 0,
            };
            const next = [...state.elements, { ...el, panel: viewRef.current }];
            pushHistory(next);
            setState((prev) => ({ ...prev, selectedId: el.id }));
        },
        [state.elements, pushHistory, panelRef],
    );

    const addSticker = useCallback(
        (sticker: { id: string; name: string; svg: string }) => {
            const frame = activeFrame(panelRef);

            if (!frame) {
                return;
            }

            const size = Math.min(frame.width, frame.height) * 0.22;
            const pos = centerIn(frame, size, size);
            const el: StickerElement = {
                id: generateId(),
                type: 'sticker',
                name: sticker.name,
                units: 'mm',
                x: pos.x,
                y: pos.y,
                width: size,
                height: size,
                rotation: 0,
                opacity: 1,
                locked: false,
                visible: true,
                scaleX: 1,
                scaleY: 1,
                stickerId: sticker.id,
                svg: sticker.svg,
            };
            const next = [...state.elements, { ...el, panel: viewRef.current }];
            pushHistory(next);
            setState((prev) => ({ ...prev, selectedId: el.id }));
        },
        [state.elements, pushHistory, panelRef],
    );

    /** `opened` marks the picture the page was opened with, which undo does not take away. */
    const addImage = useCallback(
        (
            src: string,
            name: string,
            {
                origin,
                opened = false,
                onError,
            }: {
                origin?: ArtOrigin;
                opened?: boolean;
                onError?: () => void;
            } = {},
        ) => {
            const img = new window.Image();
            img.onerror = () => onError?.();
            img.onload = () => {
                const frame = activeFrame(panelRef);

                if (!frame) {
                    return;
                }

                // An SVG that names no size has none in some browsers, so it starts as a square.
                const ratio =
                    img.width > 0 && img.height > 0
                        ? img.height / img.width
                        : 1;
                let w = frame.width * 0.42;
                let h = w * ratio;

                if (h > frame.height * 0.8) {
                    h = frame.height * 0.8;
                    w = h / Math.max(ratio, 0.01);
                }

                const pos = centerIn(frame, w, h);
                const el: ImageElement = {
                    id: generateId(),
                    type: 'image',
                    name,
                    units: 'mm',
                    src,
                    ...(origin ? { origin } : {}),
                    x: pos.x,
                    y: pos.y,
                    width: w,
                    height: h,
                    rotation: 0,
                    opacity: 1,
                    locked: false,
                    visible: true,
                    scaleX: 1,
                    scaleY: 1,
                };
                const placed = { ...el, panel: viewRef.current };

                if (opened) {
                    setState((prev) =>
                        startFrom(prev, {
                            elements: [...prev.elements, placed],
                        }),
                    );
                } else {
                    pushHistory((current) => [...current, placed]);
                }

                setState((prev) => ({ ...prev, selectedId: el.id }));
            };
            img.src = src;
        },
        [pushHistory, panelRef],
    );

    /**
     * Lays an uploaded print file under whatever is already there, with a plain colour for the trim. It is
     * what the page was opened with, so undo does not take it away.
     */
    const placeUploadedSheet = useCallback(
        (sheet: DesignElement[], trimColor: string) => {
            setState((prev) =>
                startFrom(prev, {
                    elements: [...sheet, ...prev.elements],
                    shirtColor: trimColor,
                    partColors: {},
                }),
            );
        },
        [],
    );

    const addLine = useCallback(() => {
        const frame = activeFrame(panelRef);

        if (!frame) {
            return;
        }

        const width = frame.width * 0.4;
        const pos = centerIn(frame, width, 2);
        const el: LineElement = {
            id: generateId(),
            type: 'line',
            name: 'Line',
            units: 'mm',
            x: pos.x,
            y: pos.y,
            width,
            height: 2,
            rotation: 0,
            opacity: 1,
            locked: false,
            visible: true,
            scaleX: 1,
            scaleY: 1,
            points: [0, 1, width, 1],
            stroke: '#6366f1',
            strokeWidth: 1.2,
            lineCap: 'round',
            lineJoin: 'round',
            dash: [],
        };
        const next = [...state.elements, { ...el, panel: viewRef.current }];
        pushHistory(next);
        setState((prev) => ({ ...prev, selectedId: el.id }));
    }, [state.elements, pushHistory, panelRef]);

    // ── Load Preset Full Templates ───────────────────────────────────────────
    const loadFullTemplate = useCallback(
        (templateKey: string) => {
            const placed = (
                slug: string,
                x: number,
                y: number,
                size = 60,
            ): StickerElement | null => {
                const found = libraryRef.current.find(
                    (item) => item.slug === slug,
                );

                if (!found) {
                    return null;
                }

                return {
                    id: generateId(),
                    type: 'sticker',
                    name: found.name,
                    stickerId: found.id,
                    svg: found.svg,
                    x,
                    y,
                    width: size,
                    height: size,
                    rotation: 0,
                    opacity: 1,
                    locked: false,
                    visible: true,
                    scaleX: 1,
                    scaleY: 1,
                };
            };

            let templateElements: Array<DesignElement | null> = [];

            if (templateKey === 'esports') {
                templateElements = [
                    {
                        id: generateId(),
                        type: 'shape',
                        name: 'Shield',
                        shapeType: 'triangle',
                        x: 155,
                        y: 110,
                        width: 90,
                        height: 90,
                        rotation: 180,
                        opacity: 1,
                        locked: false,
                        visible: true,
                        scaleX: 1,
                        scaleY: 1,
                        fill: '#6366f1',
                        stroke: '#ffffff',
                        strokeWidth: 2,
                    },
                    placed('crown', 170, 115),
                    {
                        id: generateId(),
                        type: 'text',
                        name: 'Title',
                        text: 'ESPORTS CHAMPIONS',
                        fontSize: 16,
                        fontFamily: 'Bebas Neue',
                        fontStyle: 'normal',
                        fontWeight: 'bold',
                        textDecoration: '',
                        fill: '#ffffff',
                        align: 'center',
                        letterSpacing: 2,
                        x: 120,
                        y: 205,
                        width: 160,
                        height: 30,
                        rotation: 0,
                        opacity: 1,
                        locked: false,
                        visible: true,
                        scaleX: 1,
                        scaleY: 1,
                    },
                    {
                        id: generateId(),
                        type: 'text',
                        name: 'Year',
                        text: `— ${new Date().getFullYear()} SEASON —`,
                        fontSize: 10,
                        fontFamily: 'Inter',
                        fontStyle: 'normal',
                        fontWeight: 'bold',
                        textDecoration: '',
                        fill: '#818cf8',
                        align: 'center',
                        letterSpacing: 1.5,
                        x: 130,
                        y: 235,
                        width: 140,
                        height: 20,
                        rotation: 0,
                        opacity: 1,
                        locked: false,
                        visible: true,
                        scaleX: 1,
                        scaleY: 1,
                    },
                ];
            } else if (templateKey === 'varsity') {
                templateElements = [
                    {
                        id: generateId(),
                        type: 'text',
                        name: 'College Arc',
                        text: 'TAILOREASE ATHLETICS',
                        fontSize: 18,
                        fontFamily: 'Oswald',
                        fontStyle: 'normal',
                        fontWeight: 'bold',
                        textDecoration: '',
                        fill: '#fbbf24',
                        align: 'center',
                        letterSpacing: 2,
                        x: 115,
                        y: 110,
                        width: 170,
                        height: 40,
                        rotation: 0,
                        opacity: 1,
                        locked: false,
                        visible: true,
                        scaleX: 1,
                        scaleY: 1,
                        stroke: '#000000',
                        strokeWidth: 1,
                    },
                    placed('trophy', 170, 155),
                    {
                        id: generateId(),
                        type: 'text',
                        name: 'Number',
                        text: '98',
                        fontSize: 42,
                        fontFamily: 'Bebas Neue',
                        fontStyle: 'normal',
                        fontWeight: 'bold',
                        textDecoration: '',
                        fill: '#ffffff',
                        align: 'center',
                        letterSpacing: 1,
                        x: 150,
                        y: 215,
                        width: 100,
                        height: 50,
                        rotation: 0,
                        opacity: 1,
                        locked: false,
                        visible: true,
                        scaleX: 1,
                        scaleY: 1,
                    },
                ];
            } else if (templateKey === 'cyberpunk') {
                templateElements = [
                    {
                        id: generateId(),
                        type: 'shape',
                        name: 'Background Box',
                        shapeType: 'rect',
                        fill: '#181825',
                        stroke: '#f43f5e',
                        strokeWidth: 2,
                        x: 125,
                        y: 120,
                        width: 150,
                        height: 120,
                        rotation: 0,
                        opacity: 0.9,
                        locked: false,
                        visible: true,
                        scaleX: 1,
                        scaleY: 1,
                        cornerRadius: 4,
                    },
                    {
                        id: generateId(),
                        type: 'text',
                        name: 'Cyber Text',
                        text: 'CYBER CITY',
                        fontSize: 22,
                        fontFamily: 'Montserrat',
                        fontStyle: 'normal',
                        fontWeight: 'bold',
                        textDecoration: '',
                        fill: '#38bdf8',
                        align: 'center',
                        letterSpacing: 3,
                        x: 130,
                        y: 140,
                        width: 140,
                        height: 30,
                        rotation: 0,
                        opacity: 1,
                        locked: false,
                        visible: true,
                        scaleX: 1,
                        scaleY: 1,
                    },
                    placed('flame', 175, 170, 50),
                ];
            } else if (templateKey === 'vintage') {
                templateElements = [
                    {
                        id: generateId(),
                        type: 'shape',
                        name: 'Circle Frame',
                        shapeType: 'circle',
                        fill: 'transparent',
                        stroke: '#fbbf24',
                        strokeWidth: 3,
                        x: 150,
                        y: 120,
                        width: 100,
                        height: 100,
                        rotation: 0,
                        opacity: 1,
                        locked: false,
                        visible: true,
                        scaleX: 1,
                        scaleY: 1,
                    },
                    placed('target', 170, 140),
                    {
                        id: generateId(),
                        type: 'text',
                        name: 'Explore Text',
                        text: 'WILD EXPLORER',
                        fontSize: 15,
                        fontFamily: 'Playfair Display',
                        fontStyle: 'italic',
                        fontWeight: 'bold',
                        textDecoration: '',
                        fill: '#fef3c7',
                        align: 'center',
                        letterSpacing: 2,
                        x: 125,
                        y: 230,
                        width: 150,
                        height: 30,
                        rotation: 0,
                        opacity: 1,
                        locked: false,
                        visible: true,
                        scaleX: 1,
                        scaleY: 1,
                    },
                ];
            }

            // The presets are laid out for the chest, so they always land on the front piece.
            const frontPanel =
                (templateRef?.current
                    ? panelById(templateRef.current, 'front')
                    : null) ??
                panelRef?.current ??
                null;
            const readyElements = templateElements
                .filter((element): element is DesignElement => element !== null)
                .map((element) => {
                    const placed = { ...element, panel: 'front' as ShirtView };

                    return frontPanel ? legacyToMm(placed, frontPanel) : placed;
                });

            if (readyElements.length > 0) {
                // Other pieces keep their artwork; only the front is replaced.
                const kept = state.elements.filter(
                    (element) => (element.panel ?? 'front') !== 'front',
                );
                pushHistory([...kept, ...readyElements]);
                setState((prev) => ({
                    ...prev,
                    activeView: 'front',
                    selectedId: readyElements[0]?.id ?? null,
                }));
            }
        },
        [pushHistory, state.elements, panelRef, templateRef],
    );

    // ── Update Elements ──────────────────────────────────────────────────────
    /** Name the `control` for typing, a slider or a colour picker, so all of it is one step. */
    const updateElement = useCallback(
        (id: string, updates: Partial<DesignElement>, control = '') => {
            // An edited picture is no longer the page it was drawn from, so that page must not be printed.
            const edited =
                'src' in updates ? { ...updates, origin: undefined } : updates;

            pushHistory(
                (current) =>
                    current.map((el) =>
                        el.id === id
                            ? ({ ...el, ...edited } as DesignElement)
                            : el,
                    ),
                control && `${id}:${control}`,
            );
        },
        [pushHistory],
    );

    const updateElementLive = useCallback(
        (id: string, updates: Partial<DesignElement>) => {
            setState((prev) => ({
                ...prev,
                elements: prev.elements.map((el) =>
                    el.id === id
                        ? ({ ...el, ...updates } as DesignElement)
                        : el,
                ),
            }));
        },
        [],
    );

    const deleteElement = useCallback(
        (id: string) => {
            const next = state.elements.filter((el) => el.id !== id);
            pushHistory(next);
            setState((prev) => ({ ...prev, selectedId: null }));
        },
        [state.elements, pushHistory],
    );

    const selectElement = useCallback((id: string | null) => {
        setState((prev) => ({ ...prev, selectedId: id }));
    }, []);

    // ── View Mode & Product Toggles ──────────────────────────────────────────
    const setViewMode = useCallback((mode: ViewMode) => {
        setState((prev) => ({ ...prev, viewMode: mode }));
    }, []);

    const setProductType = useCallback((type: ProductType) => {
        setState((prev) => ({ ...prev, productType: type }));
    }, []);

    const setPrintZone = useCallback((zone: PrintZone) => {
        setState((prev) => ({ ...prev, printZone: zone }));
    }, []);

    // Setting a part to the body colour drops it, so it follows the body again.
    const setPartColor = useCallback(
        (part: PartKey, color: string, control = `colour-${part}`) =>
            record(
                (current) =>
                    part === 'body'
                        ? { shirtColor: color }
                        : {
                              partColors: cleanPartColors(
                                  { ...current.partColors, [part]: color },
                                  current.shirtColor,
                              ),
                          },
                control,
            ),
        [record],
    );

    /** Text that cannot be read on its piece of cloth turns black or white. Returns how many changed. */
    const recolourText = useCallback(() => {
        const unreadable = state.elements.filter((el): el is TextElement => {
            const cloth = panelColor(
                pieceIdOf(el),
                state.shirtColor,
                state.partColors,
            );

            return el.type === 'text' && !readsOn(el.fill, cloth);
        });

        if (unreadable.length > 0) {
            pushHistory(
                state.elements.map((el) =>
                    unreadable.includes(el as TextElement)
                        ? ({
                              ...el,
                              fill: inkOn(
                                  panelColor(
                                      pieceIdOf(el),
                                      state.shirtColor,
                                      state.partColors,
                                  ),
                              ),
                          } as DesignElement)
                        : el,
                ),
            );
        }

        return unreadable.length;
    }, [state.elements, state.shirtColor, state.partColors, pushHistory]);

    /** Swap the whole look at once: colours and artwork. One undo brings all of it back. */
    const applyLook = useCallback(
        (look: DesignStep) => {
            record(() => ({
                elements: look.elements,
                shirtColor: look.shirtColor,
                partColors: cleanPartColors(look.partColors, look.shirtColor),
            }));
            setState((prev) => ({ ...prev, selectedId: null }));
        },
        [record],
    );

    const setActiveView = useCallback((view: ShirtView) => {
        setState((prev) => ({ ...prev, selectedId: null, activeView: view }));
    }, []);

    // ── Layer ordering ───────────────────────────────────────────────────────
    const bringForward = useCallback(
        (id: string) => {
            const idx = state.elements.findIndex((el) => el.id === id);

            if (idx === state.elements.length - 1) {
                return;
            }

            const next = [...state.elements];
            [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
            pushHistory(next);
        },
        [state.elements, pushHistory],
    );

    const sendBackward = useCallback(
        (id: string) => {
            const idx = state.elements.findIndex((el) => el.id === id);

            if (idx === 0) {
                return;
            }

            const next = [...state.elements];
            [next[idx], next[idx - 1]] = [next[idx - 1], next[idx]];
            pushHistory(next);
        },
        [state.elements, pushHistory],
    );

    const bringToFront = useCallback(
        (id: string) => {
            const idx = state.elements.findIndex((el) => el.id === id);

            if (idx === -1 || idx === state.elements.length - 1) {
                return;
            }

            const next = [...state.elements];
            const [el] = next.splice(idx, 1);
            next.push(el);
            pushHistory(next);
        },
        [state.elements, pushHistory],
    );

    const sendToBack = useCallback(
        (id: string) => {
            const idx = state.elements.findIndex((el) => el.id === id);

            if (idx === -1 || idx === 0) {
                return;
            }

            const next = [...state.elements];
            const [el] = next.splice(idx, 1);
            next.unshift(el);
            pushHistory(next);
        },
        [state.elements, pushHistory],
    );

    const reorderElements = useCallback(
        (newElements: DesignElement[]) => {
            pushHistory(newElements);
        },
        [pushHistory],
    );

    // ── Duplicate & Flips ─────────────────────────────────────────────────────
    const duplicateElement = useCallback(
        (id: string) => {
            const el = state.elements.find((e) => e.id === id);

            if (!el) {
                return;
            }

            const clone: DesignElement = {
                ...el,
                id: generateId(),
                x: el.x + 15,
                y: el.y + 15,
                name: el.name + ' copy',
            };
            const next = [...state.elements, clone];
            pushHistory(next);
            setState((prev) => ({ ...prev, selectedId: clone.id }));
        },
        [state.elements, pushHistory],
    );

    const flipHorizontal = useCallback(
        (id: string) => {
            const el = state.elements.find((e) => e.id === id);

            if (!el) {
                return;
            }

            const next = state.elements.map((e) =>
                e.id === id
                    ? ({ ...e, scaleX: (e.scaleX || 1) * -1 } as DesignElement)
                    : e,
            );
            pushHistory(next);
        },
        [state.elements, pushHistory],
    );

    const flipVertical = useCallback(
        (id: string) => {
            const el = state.elements.find((e) => e.id === id);

            if (!el) {
                return;
            }

            const next = state.elements.map((e) =>
                e.id === id
                    ? ({ ...e, scaleY: (e.scaleY || 1) * -1 } as DesignElement)
                    : e,
            );
            pushHistory(next);
        },
        [state.elements, pushHistory],
    );

    const toggleLock = useCallback(
        (id: string) => {
            const next = state.elements.map((el) =>
                el.id === id
                    ? ({ ...el, locked: !el.locked } as DesignElement)
                    : el,
            );
            pushHistory(next);
        },
        [state.elements, pushHistory],
    );

    const toggleVisibility = useCallback(
        (id: string) => {
            const next = state.elements.map((el) =>
                el.id === id
                    ? ({ ...el, visible: !el.visible } as DesignElement)
                    : el,
            );
            pushHistory(next);
        },
        [state.elements, pushHistory],
    );

    const alignElement = useCallback(
        (
            id: string,
            alignment:
                | 'left'
                | 'centerH'
                | 'right'
                | 'top'
                | 'centerV'
                | 'bottom',
        ) => {
            const zone = activeFrame(panelRef);

            if (!zone) {
                return;
            }

            const next = state.elements.map((el) => {
                if (el.id !== id) {
                    return el;
                }

                const updated = { ...el };

                switch (alignment) {
                    case 'left':
                        updated.x = zone.x;
                        break;
                    case 'centerH':
                        updated.x = zone.x + (zone.width - el.width) / 2;
                        break;
                    case 'right':
                        updated.x = zone.x + zone.width - el.width;
                        break;
                    case 'top':
                        updated.y = zone.y;
                        break;
                    case 'centerV':
                        updated.y = zone.y + (zone.height - el.height) / 2;
                        break;
                    case 'bottom':
                        updated.y = zone.y + zone.height - el.height;
                        break;
                }

                return updated as DesignElement;
            });
            pushHistory(next);
        },
        [state.elements, pushHistory, panelRef],
    );

    /** Holding an arrow key down is one step. A locked layer stays where it is, as it does under a finger. */
    const nudgeElement = useCallback(
        (id: string, dx: number, dy: number) =>
            pushHistory(
                (current) =>
                    current.map((el) =>
                        el.id === id && !el.locked
                            ? ({
                                  ...el,
                                  x: el.x + dx,
                                  y: el.y + dy,
                              } as DesignElement)
                            : el,
                    ),
                `${id}:nudge`,
            ),
        [pushHistory],
    );

    /** Select the top layer on the current piece. */
    const selectAll = useCallback(() => {
        setState((prev) => {
            const onPiece = prev.elements.filter(
                (element) =>
                    element.type !== 'background' &&
                    elementOnPanel(element, prev.activeView),
            );

            return onPiece.length > 0
                ? { ...prev, selectedId: onPiece[onPiece.length - 1].id }
                : prev;
        });
    }, []);

    /** Tab / Shift+Tab through the layers on the current piece. */
    const cycleSelection = useCallback((direction: 1 | -1) => {
        setState((prev) => {
            const onPiece = prev.elements.filter(
                (element) =>
                    element.type !== 'background' &&
                    element.visible &&
                    elementOnPanel(element, prev.activeView),
            );

            if (onPiece.length === 0) {
                return prev;
            }

            const index = onPiece.findIndex(
                (element) => element.id === prev.selectedId,
            );
            const next =
                index === -1
                    ? direction === 1
                        ? 0
                        : onPiece.length - 1
                    : (index + direction + onPiece.length) % onPiece.length;

            return { ...prev, selectedId: onPiece[next].id };
        });
    }, []);

    /** Put a copy of an element on another piece, optionally mirrored left to right (for sleeves). */
    const copyToPanel = useCallback(
        (id: string, targetId: ShirtView, mirror = false) => {
            const element = state.elements.find((item) => item.id === id);
            const template = templateRef?.current;
            const target = template ? panelById(template, targetId) : null;

            if (!element || !template || !target) {
                return;
            }

            const sourcePanel =
                panelById(template, pieceIdOf(element)) ?? target;
            const source = legacyToMm(element, sourcePanel);
            const placed = clampIntoPanel(
                {
                    ...source,
                    id: generateId(),
                    panel: targetId,
                    name: `${source.name} (${target.label})`,
                    x: mirror
                        ? sourcePanel.widthMm - source.x - source.width
                        : source.x,
                    rotation: mirror
                        ? -(source.rotation || 0)
                        : source.rotation,
                },
                target,
            ) as DesignElement;

            pushHistory([...state.elements, placed]);
            setState((prev) => ({
                ...prev,
                activeView: targetId,
                selectedId: placed.id,
            }));
        },
        [state.elements, pushHistory, templateRef],
    );

    const clipboard = useRef<DesignElement | null>(null);

    const copySelected = useCallback(() => {
        const element = state.elements.find(
            (item) => item.id === state.selectedId,
        );

        if (element) {
            clipboard.current = element;
        }

        return Boolean(element);
    }, [state.elements, state.selectedId]);

    const pasteClipboard = useCallback(() => {
        const copied = clipboard.current;
        const panel = panelRef?.current;

        if (!copied || !panel) {
            return false;
        }

        const template = templateRef?.current;
        const sourcePanel = template
            ? (panelById(template, pieceIdOf(copied)) ?? panel)
            : panel;
        const source = legacyToMm(copied, sourcePanel);
        const placed = clampIntoPanel(
            {
                ...source,
                id: generateId(),
                panel: viewRef.current,
                name: `${source.name} copy`,
                x: source.x + 10,
                y: source.y + 10,
            },
            panel,
        ) as DesignElement;

        clipboard.current = placed;
        pushHistory([...state.elements, placed]);
        setState((prev) => ({ ...prev, selectedId: placed.id }));

        return true;
    }, [state.elements, pushHistory, panelRef, templateRef]);

    /** Size an element to a named placement zone and centre it there. */
    const placeInZone = useCallback(
        (id: string, zone: PlacementZone) => {
            const element = state.elements.find((item) => item.id === id);
            const panel = panelRef?.current;

            if (!element || !panel) {
                return;
            }

            const normalised = legacyToMm(element, panel);
            const fitted = fitIntoZone(normalised, zone);
            pushHistory(
                state.elements.map((item) =>
                    item.id === id
                        ? ({
                              ...normalised,
                              ...fitted,
                              rotation: 0,
                          } as DesignElement)
                        : item,
                ),
            );
        },
        [state.elements, pushHistory, panelRef],
    );

    const setZoom = useCallback((zoom: number) => {
        setState((prev) => ({
            ...prev,
            zoom: clampZoom(zoom),
        }));
    }, []);

    const zoomIn = useCallback(() => {
        setState((prev) => ({ ...prev, zoom: clampZoom(prev.zoom * 1.2) }));
    }, []);

    const zoomOut = useCallback(() => {
        setState((prev) => ({
            ...prev,
            zoom: clampZoom(prev.zoom / 1.2),
        }));
    }, []);

    const fitToCanvas = useCallback(() => {
        setState((prev) => ({ ...prev, zoom: 1, panX: 0, panY: 0 }));
    }, []);

    const toggleGrid = useCallback(() => {
        setState((prev) => ({ ...prev, showGrid: !prev.showGrid }));
    }, []);

    const toggleSnap = useCallback(() => {
        setState((prev) => ({ ...prev, snapEnabled: !prev.snapEnabled }));
    }, []);

    const renameElement = useCallback(
        (id: string, name: string) => updateElement(id, { name }),
        [updateElement],
    );

    const migrateElements = useCallback((template: GarmentTemplate) => {
        setState((prev) => {
            if (prev.elements.every((element) => element.units === 'mm')) {
                return prev;
            }

            const convert = <S extends DesignStep>(step: S): S => ({
                ...step,
                elements: toMillimetres(step.elements, template),
            });

            return {
                ...convert(prev),
                history: prev.history.map(convert),
                opened: convert(prev.opened),
            };
        });
    }, []);

    const updateLive3dTexture = useCallback((dataUrl: string) => {
        setState((prev) => ({ ...prev, live3dDataUrl: dataUrl }));
    }, []);

    const exportToDataURL = useCallback(
        (
            mimeType: 'image/jpeg' | 'image/png' = 'image/jpeg',
        ): string | null => {
            if (!stageRef.current) {
                return null;
            }

            const stage = stageRef.current;
            stage.find('Transformer').forEach((t: any) => t.hide());
            const dataUrl = stage.toDataURL({ mimeType, quality: 0.95 });
            stage.find('Transformer').forEach((t: any) => t.show());

            return dataUrl;
        },
        [],
    );

    const selectedElement =
        state.elements.find((el) => el.id === state.selectedId) ?? null;

    return {
        state,
        stageRef,
        selectedElement,
        setBackground,
        addText,
        addTeamKit,
        addShape,
        addSticker,
        addImage,
        placeUploadedSheet,
        addLine,
        loadFullTemplate,
        updateElement,
        updateElementLive,
        deleteElement,
        selectElement,
        renameElement,
        setViewMode,
        setProductType,
        setPrintZone,
        setPartColor,
        recolourText,
        applyLook,
        setActiveView,
        bringForward,
        sendBackward,
        bringToFront,
        sendToBack,
        reorderElements,
        duplicateElement,
        flipHorizontal,
        flipVertical,
        toggleLock,
        toggleVisibility,
        alignElement,
        nudgeElement,
        selectAll,
        cycleSelection,
        copyToPanel,
        copySelected,
        pasteClipboard,
        placeInZone,
        setZoom,
        zoomIn,
        zoomOut,
        fitToCanvas,
        toggleGrid,
        toggleSnap,
        updateLive3dTexture,
        migrateElements,
        undo,
        redo,
        exportToDataURL,
        canUndo: state.historyIndex > 0,
        canRedo: state.historyIndex < state.history.length - 1,
        unsaved: hasChanged(state),
    };
}
