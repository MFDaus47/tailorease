import { Head, router, usePage } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Maximize2,
    ZoomIn,
    ZoomOut,
} from 'lucide-react';
import {
    useEffect,
    useCallback,
    useLayoutEffect,
    useMemo,
    useState,
    useRef,
} from 'react';
import type { LibrarySticker } from '../components/designer/AssetLibrary';
import ChoiceTray from '../components/designer/ChoiceTray';
import DesignCanvas from '../components/designer/DesignCanvas';
import KeyboardShortcutsPanel from '../components/designer/KeyboardShortcutsPanel';
import LayerSheet from '../components/designer/LayerSheet';
import PartList from '../components/designer/PartList';
import PreflightInspectorModal, {
    inspect,
} from '../components/designer/PreflightInspectorModal';
import RightSidebar from '../components/designer/RightSidebar';
import Studio3DLiveView from '../components/designer/Studio3DLiveView';
import StudioShowcaseModal from '../components/designer/StudioShowcaseModal';
import Topbar from '../components/designer/Topbar';
import type { PrintCheck } from '../components/designer/Topbar';
import { useDesignDraft } from '../hooks/use-design-draft';
import { generateId, useDesigner } from '../hooks/use-designer';
import type { StickerRecord } from '../hooks/use-designer';
import { useLeaveWarning } from '../hooks/use-leave-warning';
import { useOrderTeam } from '../hooks/use-order-team';
import { inkOn } from '../lib/contrast';
import { designDraftKey } from '../lib/design-draft';
import { composeDesignerPreview } from '../lib/designer-atlas';
import { ensureFonts, textFamilies } from '../lib/designer-fonts';
import {
    coversPanel,
    panelArtElements,
    uploadedPages,
    wholePage,
} from '../lib/designer-upload';
import {
    loadGarmentTemplate,
    modelForProduct,
    productTypeForModel,
} from '../lib/garment-template';
import type { GarmentTemplate, Panel, PanelId } from '../lib/garment-template';
import { pieceIdOf } from '../lib/panel-space';
import { panelColor } from '../lib/part-colors';
import type { PartColors } from '../lib/part-colors';
import { zonesFor } from '../lib/placement-zones';
import { splitSheet } from '../lib/print-sheet';
import {
    designFromElements,
    elementOnPanel,
    PANEL_VIEWS,
} from '../lib/production-doc';
import { buildElementLayoutSvg, embedImages } from '../lib/production-export';
import { partsFor } from '../lib/studio-parts';
import type { StudioPart } from '../lib/studio-parts';
import type { Look } from '../lib/studio-templates';
import {
    SAMPLE_KIT,
    teamKitOf,
    withPlayer,
    withTeamKit,
} from '../lib/team-kit';
import type { TeamKit } from '../lib/team-kit';
import { isBlank, realPlayers } from '../lib/team-list';
import type { Player } from '../lib/team-list';
import type {
    BackgroundElement,
    DesignElement,
    ProductType,
} from '../types/designer';
import '../../css/designer.css';

interface DesignerPageProps {
    /**
     * Called when the user saves the design.
     * Receives the flat JPEG/PNG data-URL to pass as `designUrl` to ShirtViewer.
     */
    onSave?: (dataUrl: string) => void;
}

type SavedDesign = {
    id: string;
    name: string;
    productType: ProductType;
    shirtColor: string;
    partColors?: PartColors | null;
    elements: DesignElement[];
    preview: string;
    orderId: string | null;
};

/** The server takes a print layout of 12 MB. This leaves room for the rest of the form. */
const MAX_LAYOUT = 11_000_000;

const LEAVE = 'This design isn\u2019t saved yet. Leave anyway?';

export default function DesignerPage({ onSave }: DesignerPageProps) {
    const { url, props } = usePage<{
        stickers?: LibrarySticker[];
        design?: SavedDesign | null;
        returnTo?: string;
        auth: { user: { id: string } };
    }>();
    const stickers = props.stickers ?? [];
    const savedDesign = props.design ?? null;

    const searchParams = useMemo(
        () => new URLSearchParams(url.includes('?') ? url.split('?')[1] : ''),
        [url],
    );

    // `campaign` is what links made before the rename carry; it is read only as a fallback.
    const designName =
        searchParams.get('name') ??
        searchParams.get('campaign') ??
        'Untitled design';
    // Only accept GLBs served from /models/ so the query string can't point the viewer elsewhere.
    const requestedModel = searchParams.get('model');
    const modelPath =
        requestedModel && /^\/models\/[\w-]+\.glb$/.test(requestedModel)
            ? requestedModel
            : null;
    const uploadPlaced = useRef(false);
    // Cutting an uploaded sheet into pieces takes a few seconds on a phone.
    const [placing, setPlacing] = useState(
        () => uploadedPages(searchParams).length > 0,
    );

    const [isSaving, setIsSaving] = useState(false);
    const [toast, setToast] = useState<{
        message: string;
        type: 'success' | 'error' | 'info';
    } | null>(null);
    const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const [dialog, setDialog] = useState<
        'showcase' | 'shortcuts' | 'check' | null
    >(null);
    const closeDialog = () => setDialog(null);

    // Fine-tune opens the full properties panel beside the stage.
    const [fineTune, setFineTune] = useState(false);
    const [partId, setPartId] = useState<string>(
        searchParams.get('part') === 'kit' ? 'kit' : 'style',
    );
    const [hintSeen, setHintSeen] = useState(
        () =>
            typeof window === 'undefined' ||
            window.localStorage.getItem('studio-hint') === '1',
    );
    const [check, setCheck] = useState<PrintCheck>(null);
    const [collarUrl, setCollarUrl] = useState<string | null>(null);
    const [template, setTemplate] = useState<GarmentTemplate | null>(null);
    const previewToken = useRef(0);
    const panelRef = useRef<Panel | null>(null);
    const templateRef = useRef<GarmentTemplate | null>(null);
    const [hoverZone, setHoverZone] = useState<string | null>(null);

    const {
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
        updateElement,
        updateElementLive,
        deleteElement,
        selectElement,
        renameElement,
        setViewMode,
        setPartColor,
        recolourText,
        applyLook,
        setActiveView,
        bringForward,
        sendBackward,
        bringToFront,
        sendToBack,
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
        updateLive3dTexture,
        migrateElements,
        undo,
        redo,
        canUndo,
        canRedo,
        unsaved,
    } = useDesigner(
        stickers as StickerRecord[],
        savedDesign ??
            (modelPath
                ? { productType: productTypeForModel(modelPath) }
                : null),
        panelRef,
        templateRef,
    );

    // ── Toast helper ─────────────────────────────────────────────────────────
    const showToast = useCallback(
        (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
            clearTimeout(toastTimer.current);
            setToast({ message: msg, type });
            toastTimer.current = setTimeout(
                () => setToast(null),
                type === 'error' ? 6000 : 3000,
            );
        },
        [],
    );

    // ── Work that is not saved yet ───────────────────────────────────────────
    const allowLeave = useLeaveWarning(unsaved, LEAVE);
    const draft = useDesignDraft(
        designDraftKey(String(props.auth.user.id), searchParams),
        state,
        unsaved && !isSaving,
    );

    const garmentModel = modelForProduct(state.productType, modelPath);
    const activePanel =
        template?.panels.find((item) => item.id === state.activeView) ?? null;
    useLayoutEffect(() => {
        panelRef.current = activePanel;
        templateRef.current = template;
    }, [activePanel, template]);

    // Artwork sent from the order form. A sheet of garment pieces is split the way the order form splits it,
    // one picture per piece; anything else is a single picture, centred on the piece in view.
    useEffect(() => {
        const pages = uploadedPages(searchParams);

        if (
            pages.length === 0 ||
            uploadPlaced.current ||
            !template ||
            !activePanel
        ) {
            return;
        }

        uploadPlaced.current = true;
        const trim =
            searchParams.get('trim') === '#000000' ? '#000000' : '#ffffff';

        void splitSheet(pages, template)
            .catch(() => null)
            .then((art) => {
                // Without the file itself, the pictures are all there is, and the print check has to say so.
                const kept = searchParams.has('original');

                if (art && art.length > 0) {
                    const pieces = kept
                        ? art
                        : art.map(({ panel, src }) => ({ panel, src }));
                    placeUploadedSheet(
                        panelArtElements(pieces, template),
                        trim,
                    );
                } else {
                    addImage(pages[0], 'Uploaded artwork', {
                        origin: kept ? wholePage(0) : undefined,
                        opened: true,
                        onError: () =>
                            showToast(
                                'Your file could not be opened here. Go back and upload it again.',
                                'error',
                            ),
                    });
                }

                setPlacing(false);
            });
    }, [
        searchParams,
        template,
        activePanel,
        addImage,
        placeUploadedSheet,
        showToast,
    ]);
    const patternViews = template
        ? template.panels.map((item) => ({ id: item.id, label: item.label }))
        : PANEL_VIEWS;
    const activeZones = useMemo(
        () => (activePanel ? zonesFor(activePanel) : []),
        [activePanel],
    );

    // Layers from every piece share one list, so picking one jumps to the piece it belongs to.
    const handleSelectLayer = (id: string | null) => {
        if (id) {
            const element = state.elements.find((item) => item.id === id);

            if (element && !elementOnPanel(element, state.activeView)) {
                const piece = pieceIdOf(element);
                setActiveView(piece);
                setPartId(
                    piece === 'front' || piece === 'back'
                        ? piece
                        : 'sleeve-art',
                );
                setViewMode('2d');
            }
        }

        selectElement(id);
    };

    useEffect(() => {
        let cancelled = false;

        void loadGarmentTemplate(garmentModel)
            .then((next) => {
                if (!cancelled) {
                    setTemplate(next);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setTemplate(null);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [garmentModel]);

    useEffect(() => {
        if (template) {
            migrateElements(template);
        }
    }, [template, migrateElements]);

    useEffect(() => {
        if (
            template &&
            !template.panels.some((item) => item.id === state.activeView)
        ) {
            setActiveView('front');
        }
    }, [template, state.activeView, setActiveView]);

    // ── The team this design is for ──────────────────────────────────────────
    const team = useOrderTeam(
        searchParams.get('order'),
        Number(searchParams.get('line')) || 0,
    );
    const [askedRow, setAskedRow] = useState(0);
    const teamPlayers = team?.players ?? [];
    const teamRows = teamPlayers.flatMap((player, row) =>
        isBlank(player) ? [] : [row],
    );
    // A row that was emptied or removed gives way to the first player there is.
    const shownRow =
        partId !== 'kit' || teamRows.length === 0
            ? null
            : teamRows.includes(askedRow)
              ? askedRow
              : teamRows[0];
    const shownPlayer = shownRow === null ? null : teamPlayers[shownRow];
    const shownName = shownPlayer?.name;
    const shownNumber = shownPlayer?.number;
    const wornElements = useMemo(
        () =>
            shownName === undefined || shownNumber === undefined
                ? state.elements
                : withPlayer(
                      state.elements,
                      { name: shownName, number: shownNumber },
                      template?.panels.find((item) => item.id === 'back') ??
                          null,
                  ),
        [state.elements, shownName, shownNumber, template],
    );
    // Counted from the latest row, not the one on screen, so quick taps all count.
    const stepPlayer = (step: number) =>
        setAskedRow((current) => {
            const at = Math.max(0, teamRows.indexOf(current));

            return teamRows[(at + step + teamRows.length) % teamRows.length];
        });

    // Paint every panel into the same sheet an uploaded print file uses, then put that on the shirt.
    const sync3dTexture = useCallback(() => {
        const token = previewToken.current + 1;
        previewToken.current = token;

        void loadGarmentTemplate(garmentModel)
            .then((template) =>
                composeDesignerPreview(
                    template,
                    wornElements,
                    state.shirtColor,
                    1024,
                    'image/jpeg',
                    state.partColors,
                ),
            )
            .then((preview) => {
                if (token !== previewToken.current) {
                    return;
                }

                updateLive3dTexture(preview.atlas);
                setCollarUrl(preview.collar);
            })
            .catch(() => undefined);
    }, [
        garmentModel,
        wornElements,
        state.shirtColor,
        state.partColors,
        updateLive3dTexture,
        setCollarUrl,
    ]);

    useEffect(() => {
        const timer = setTimeout(() => {
            sync3dTexture();
        }, 200);

        return () => clearTimeout(timer);
    }, [sync3dTexture]);

    // The print check runs in the background so the chip in the top bar is always current.
    useEffect(() => {
        if (!template) {
            return;
        }

        let live = true;
        const timer = setTimeout(() => {
            void inspect(
                template,
                state.elements,
                state.shirtColor,
                state.partColors,
            )
                .then((findings) => {
                    if (live) {
                        setCheck({
                            fail: findings.filter(
                                (finding) => finding.level === 'fail',
                            ).length,
                            warn: findings.filter(
                                (finding) => finding.level === 'warn',
                            ).length,
                        });
                    }
                })
                .catch(() => live && setCheck(null));
        }, 900);

        return () => {
            live = false;
            clearTimeout(timer);
        };
    }, [template, state.elements, state.shirtColor, state.partColors]);

    // ── Keyboard shortcuts ───────────────────────────────────────────────────
    useEffect(() => {
        // An open window has the keyboard: Delete there must not remove a layer behind it.
        if (dialog) {
            return;
        }

        const handler = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement;
            const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(
                target.tagName,
            );

            if (
                !isInput &&
                (e.metaKey || e.ctrlKey) &&
                e.key.toLowerCase() === 'z'
            ) {
                e.preventDefault();

                if (e.shiftKey) {
                    redo();
                } else {
                    undo();
                }
            }

            if (
                !isInput &&
                (e.metaKey || e.ctrlKey) &&
                e.key.toLowerCase() === 'y'
            ) {
                e.preventDefault();
                redo();
            }

            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'g') {
                e.preventDefault();
                toggleGrid();
            }

            if ((e.metaKey || e.ctrlKey) && e.key === '0') {
                e.preventDefault();
                fitToCanvas();
            }

            if (
                (e.metaKey || e.ctrlKey) &&
                e.key.toLowerCase() === 'a' &&
                !isInput
            ) {
                e.preventDefault();
                selectAll();
            }

            if (
                !isInput &&
                (e.key === 'Delete' || e.key === 'Backspace') &&
                state.selectedId
            ) {
                e.preventDefault();
                deleteElement(state.selectedId);
            }

            if (
                !isInput &&
                (e.metaKey || e.ctrlKey) &&
                e.key.toLowerCase() === 'd' &&
                state.selectedId
            ) {
                e.preventDefault();
                duplicateElement(state.selectedId);
            }

            if (
                !isInput &&
                e.shiftKey &&
                e.key.toUpperCase() === 'H' &&
                state.selectedId
            ) {
                e.preventDefault();
                flipHorizontal(state.selectedId);
            }

            if (
                !isInput &&
                e.shiftKey &&
                e.key.toUpperCase() === 'V' &&
                state.selectedId
            ) {
                e.preventDefault();
                flipVertical(state.selectedId);
            }

            if (
                !isInput &&
                state.selectedId &&
                ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
                    e.key,
                )
            ) {
                e.preventDefault();
                const step = e.shiftKey ? 10 : 1;
                const dx =
                    e.key === 'ArrowLeft'
                        ? -step
                        : e.key === 'ArrowRight'
                          ? step
                          : 0;
                const dy =
                    e.key === 'ArrowUp'
                        ? -step
                        : e.key === 'ArrowDown'
                          ? step
                          : 0;
                nudgeElement(state.selectedId, dx, dy);
            }

            if (!isInput && e.key === 'Escape') {
                selectElement(null);
            }
        };
        window.addEventListener('keydown', handler);

        return () => window.removeEventListener('keydown', handler);
    }, [
        undo,
        redo,
        toggleGrid,
        fitToCanvas,
        selectAll,
        deleteElement,
        duplicateElement,
        flipHorizontal,
        flipVertical,
        nudgeElement,
        selectElement,
        state.selectedId,
        dialog,
    ]);

    // ── Export design ────────────────────────────────────────────────────────
    const handleExport = useCallback(
        (format: 'jpeg' | 'png' | 'svg') => {
            void loadGarmentTemplate(garmentModel)
                .then(async (template) => {
                    if (format === 'svg') {
                        await ensureFonts(textFamilies(state.elements));
                        const svg = buildElementLayoutSvg(
                            template,
                            await embedImages(state.elements),
                            state.shirtColor,
                            state.partColors,
                        );
                        const blob = new Blob([svg], { type: 'image/svg+xml' });
                        const href = URL.createObjectURL(blob);
                        const anchor = document.createElement('a');
                        anchor.href = href;
                        anchor.download = `tailorease-print-${Date.now()}.svg`;
                        anchor.click();
                        URL.revokeObjectURL(href);
                        showToast('Print layout exported.', 'success');

                        return;
                    }

                    const preview = await composeDesignerPreview(
                        template,
                        state.elements,
                        state.shirtColor,
                        2048,
                        format === 'png' ? 'image/png' : 'image/jpeg',
                        state.partColors,
                    );
                    const anchor = document.createElement('a');
                    anchor.href = preview.atlas;
                    anchor.download = `tailorease-print-${Date.now()}.${format === 'png' ? 'png' : 'jpg'}`;
                    anchor.click();
                    showToast('Print preview exported.', 'success');
                })
                .catch(() =>
                    showToast('The print file could not be built.', 'error'),
                );
        },
        [
            garmentModel,
            showToast,
            state.elements,
            state.shirtColor,
            state.partColors,
        ],
    );

    const handleBack = () => {
        if (unsaved && !window.confirm(LEAVE)) {
            return;
        }

        allowLeave();

        // A designer opened in its own tab has no page to go back to.
        if (window.history.length > 1) {
            window.history.back();
        } else {
            router.visit(props.returnTo ?? '/order-form');
        }
    };

    // ── Save design ──────────────────────────────────────────────────────────
    const savingRef = useRef(false);
    const forgetDraft = draft.forget;
    const handleSave = useCallback(async () => {
        // Ctrl+S, a double click, or a slow atlas must not post the design twice.
        if (savingRef.current) {
            return;
        }

        if (
            !state.elements.some(
                (element) =>
                    element.visible &&
                    !(element.type === 'text' && element.text.trim() === ''),
            )
        ) {
            showToast(
                'Add a pattern, some text or a picture before saving.',
                'info',
            );

            return;
        }

        savingRef.current = true;
        team?.keep();
        setIsSaving(true);

        let previewUrl = '';
        let printSvg: string | undefined;

        try {
            const template = await loadGarmentTemplate(garmentModel);
            const preview = await composeDesignerPreview(
                template,
                state.elements,
                state.shirtColor,
                2048,
                'image/jpeg',
                state.partColors,
            );
            previewUrl = preview.atlas;

            // If the shop layout cannot be built, the design still saves with its atlas, and the person is told.
            try {
                await ensureFonts(textFamilies(state.elements));

                // Pictures go in as they were uploaded. Only when they do not all fit are they made smaller, and
                // then no smaller than cloth can show.
                for (const dpi of [Infinity, 300, 200, 150]) {
                    const svg = buildElementLayoutSvg(
                        template,
                        await embedImages(state.elements, dpi),
                        state.shirtColor,
                        state.partColors,
                    );

                    if (svg.length < MAX_LAYOUT) {
                        printSvg = svg;
                        break;
                    }
                }
            } catch {
                printSvg = undefined;
            }
        } catch {
            savingRef.current = false;
            setIsSaving(false);
            showToast('The print file could not be built.', 'error');

            return;
        }

        router.post(
            '/designs',
            {
                id: savedDesign?.id,
                name: designName,
                product_type: state.productType,
                shirt_color: state.shirtColor,
                part_colors: state.partColors,
                elements: JSON.parse(JSON.stringify(state.elements)),
                production: designFromElements(garmentModel, null),
                preview: previewUrl,
                preview_layout: 'sheet',
                print_svg: printSvg,
                original: searchParams.get('original'),
                order_id: searchParams.get('order'),
                return: props.returnTo ?? '/order-form',
            },
            {
                onSuccess: () => {
                    forgetDraft();
                    onSave?.(previewUrl);
                    showToast(
                        printSvg
                            ? 'Design saved.'
                            : 'Design saved, but its print layout could not be built. Use smaller pictures, then save again.',
                        printSvg ? 'success' : 'error',
                    );
                },
                onError: (errors) => {
                    // A refused request already says why in the app's own toast.
                    if (!errors.refused) {
                        showToast(
                            Object.values(errors)[0] ??
                                'The design could not be saved. Try again.',
                            'error',
                        );
                    }
                },
                onFinish: () => {
                    savingRef.current = false;
                    setIsSaving(false);
                },
            },
        );
    }, [
        garmentModel,
        savedDesign?.id,
        designName,
        state.productType,
        state.shirtColor,
        state.partColors,
        state.elements,
        props.returnTo,
        onSave,
        showToast,
        searchParams,
        setIsSaving,
        forgetDraft,
        team,
    ]);

    // ── More shortcuts: save, zoom, copy and paste, layer cycling, jump to a piece ─────
    useEffect(() => {
        if (dialog) {
            return;
        }

        const handler = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement;
            const isInput =
                ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
                target.isContentEditable;
            const mod = e.metaKey || e.ctrlKey;
            const key = e.key.toLowerCase();

            if (mod && key === 's') {
                e.preventDefault();
                void handleSave();

                return;
            }

            if (isInput) {
                return;
            }

            if (mod && key === 'c') {
                if (!window.getSelection()?.toString() && copySelected()) {
                    e.preventDefault();
                    showToast(
                        'Copied. Switch piece and paste to reuse it.',
                        'info',
                    );
                }
            } else if (mod && key === 'v') {
                if (pasteClipboard()) {
                    e.preventDefault();
                }
            } else if (!mod && !e.altKey && (e.key === '+' || e.key === '=')) {
                zoomIn();
            } else if (!mod && !e.altKey && (e.key === '-' || e.key === '_')) {
                zoomOut();
            } else if (
                e.key === 'Tab' &&
                !mod &&
                (target === document.body || target.tagName === 'CANVAS')
            ) {
                // Tab walks the layers only from the canvas; elsewhere it keeps moving focus through the controls.
                e.preventDefault();
                cycleSelection(e.shiftKey ? -1 : 1);
            } else if (e.altKey && /^[1-9]$/.test(e.key)) {
                const view = patternViews[Number(e.key) - 1];

                if (view) {
                    e.preventDefault();
                    setActiveView(view.id);
                }
            } else if (e.key === '?') {
                setDialog('shortcuts');
            }
        };

        window.addEventListener('keydown', handler);

        return () => window.removeEventListener('keydown', handler);
    }, [
        handleSave,
        copySelected,
        pasteClipboard,
        zoomIn,
        zoomOut,
        cycleSelection,
        patternViews,
        setActiveView,
        showToast,
        dialog,
    ]);

    const handleUpdateCommit = useCallback(
        (id: string, attrs: Partial<DesignElement>) => {
            updateElement(id, attrs);
        },
        [updateElement],
    );

    // ── What the studio lets a person work on ────────────────────────────────
    const parts = useMemo(() => partsFor(template), [template]);
    const part: StudioPart =
        parts.find((item) => item.id === partId) ?? parts[0];
    const partSwatches = {
        body: state.shirtColor,
        sleeves: state.partColors.sleeves ?? state.shirtColor,
        collar: state.partColors.collar ?? state.shirtColor,
    };
    const partCounts = useMemo(() => {
        const count = (...ids: PanelId[]) =>
            state.elements.filter(
                (element) =>
                    element.type !== 'background' &&
                    element.visible &&
                    ids.some((id) => elementOnPanel(element, id)),
            ).length;

        return {
            front: count('front'),
            back: count('back'),
            'sleeve-art': count('sleeve_left', 'sleeve_right'),
        };
    }, [state.elements]);
    // The background has its own part in the list, so it is not offered as a layer to pick up.
    const artwork = useMemo(
        () => state.elements.filter((element) => element.type !== 'background'),
        [state.elements],
    );
    const layers = useMemo(
        () =>
            artwork.filter(
                (element) =>
                    element.visible &&
                    elementOnPanel(element, state.activeView),
            ),
        [artwork, state.activeView],
    );
    const background =
        state.elements.find(
            (element): element is BackgroundElement =>
                element.type === 'background',
        ) ?? null;
    const frontPanel = template?.panels.find((item) => item.id === 'front');
    const backgroundHidden = Boolean(
        frontPanel &&
        artwork.some(
            (element) =>
                element.type === 'image' &&
                element.visible &&
                elementOnPanel(element, 'front') &&
                coversPanel(element, frontPanel),
        ),
    );

    const pickPart = (next: StudioPart) => {
        setPartId(next.id);
        selectElement(null);

        if (next.kind === 'art') {
            setActiveView(
                next.id === 'sleeve-art' && state.activeView === 'sleeve_right'
                    ? 'sleeve_right'
                    : next.panel,
            );
            setViewMode('2d');
        } else {
            setViewMode('3d');

            if (next.kind === 'kit') {
                setActiveView('back');
            } else if (state.activeView === 'back') {
                setActiveView('front');
            }
        }
    };

    const handleApplyLook = (look: Look) => {
        const back = template?.panels.find((item) => item.id === 'back');

        // A style replaces everything on the shirt. A team still needs its lettering after that.
        applyLook(
            back && teamRows.length > 0
                ? {
                      ...look,
                      elements: withTeamKit(
                          look.elements,
                          teamKitOf(state.elements) ?? SAMPLE_KIT,
                          back,
                          inkOn(look.shirtColor),
                          generateId,
                      ),
                  }
                : look,
        );
        setViewMode('3d');
        showToast('Style applied. Change any part you like.', 'success');
    };

    const handleTeamKit = (kit: TeamKit) => {
        if (!addTeamKit(kit) && !teamKitOf(state.elements)) {
            showToast('Type a name or a number first.', 'info');
        }

        setViewMode('3d');
    };

    const handleTeam = (players: Player[] | null) => {
        team?.setPlayers(players);

        // The names have nowhere to go until there is lettering on the back to follow.
        if (
            players &&
            realPlayers(players).length > 0 &&
            !teamKitOf(state.elements)
        ) {
            addTeamKit(SAMPLE_KIT);
        }
    };

    const handleRecolour = () => {
        const changed = recolourText();
        showToast(
            changed === 0
                ? 'All your text already reads well on this shirt.'
                : `${changed === 1 ? '1 piece' : `${changed} pieces`} of text changed to stand out on the shirt.`,
            changed === 0 ? 'info' : 'success',
        );
    };

    const dismissHint = () => {
        window.localStorage.setItem('studio-hint', '1');
        setHintSeen(true);
    };

    return (
        <>
            <Head title={`${designName} - Design studio`} />

            {/* Full Bleed Viewport Container (fixed inset-0 z-50 bg-slate-950) */}
            <div className="designer-root fixed inset-0 z-50 flex h-dvh flex-col overflow-hidden bg-background text-foreground">
                <h1 className="sr-only">Design studio</h1>

                <Topbar
                    designName={designName}
                    canUndo={canUndo}
                    canRedo={canRedo}
                    check={check}
                    onBack={handleBack}
                    onUndo={undo}
                    onRedo={redo}
                    onOpenShortcuts={() => setDialog('shortcuts')}
                    onOpenShowcase={() => setDialog('showcase')}
                    onOpenPreflight={() => setDialog('check')}
                    onExport={handleExport}
                    onSave={handleSave}
                    isSaving={isSaving}
                />

                <div className="designer-workspace relative flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
                    <PartList
                        orientation="column"
                        parts={parts}
                        activeId={part.id}
                        colours={partSwatches}
                        counts={partCounts}
                        onPick={pickPart}
                    />

                    <main
                        className={`designer-canvas-area relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${part.kind === 'kit' && team?.players ? 'lg:flex-row!' : ''}`}
                        role="main"
                        aria-label="Design stage"
                    >
                        <div className="relative flex min-h-0 min-w-0 flex-1">
                            {state.viewMode === '2d' && part.kind === 'art' ? (
                                <div className="flex h-full min-h-0 w-full min-w-0">
                                    {activePanel ? (
                                        <DesignCanvas
                                            stageRef={stageRef}
                                            elements={state.elements}
                                            selectedId={state.selectedId}
                                            shirtColor={panelColor(
                                                state.activeView,
                                                state.shirtColor,
                                                state.partColors,
                                            )}
                                            panel={activePanel}
                                            activeView={state.activeView}
                                            zoom={state.zoom}
                                            showGrid={state.showGrid}
                                            snapEnabled={state.snapEnabled}
                                            showGuides={false}
                                            showCutPreview
                                            highlightZoneId={hoverZone}
                                            onSelect={selectElement}
                                            onUpdateLive={updateElementLive}
                                            onUpdateCommit={handleUpdateCommit}
                                            onZoomChange={setZoom}
                                        />
                                    ) : (
                                        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
                                            Loading the garment pattern…
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="flex h-full min-h-0 w-full min-w-0 items-center justify-center p-2">
                                    <Studio3DLiveView
                                        view={
                                            part.kind === 'kit' ||
                                            state.activeView === 'back'
                                                ? 'back'
                                                : 'front'
                                        }
                                        color={state.shirtColor}
                                        designUrl={state.live3dDataUrl}
                                        modelPath={garmentModel}
                                        trimColor={
                                            state.partColors.collar ??
                                            state.shirtColor
                                        }
                                        collarUrl={collarUrl}
                                    />
                                </div>
                            )}

                            {part.kind === 'art' && (
                                <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2">
                                    <div
                                        className="pointer-events-auto flex rounded-lg border border-border bg-card/95 p-0.5 shadow-md"
                                        role="group"
                                        aria-label="Stage view"
                                    >
                                        {(
                                            [
                                                ['2d', 'Place art'],
                                                ['3d', 'On the shirt'],
                                            ] as const
                                        ).map(([mode, label]) => (
                                            <button
                                                key={mode}
                                                type="button"
                                                aria-pressed={
                                                    state.viewMode === mode
                                                }
                                                onClick={() =>
                                                    setViewMode(mode)
                                                }
                                                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${state.viewMode === mode ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>
                                    {state.viewMode === '2d' && (
                                        <div className="pointer-events-auto flex rounded-lg border border-border bg-card/95 p-0.5 shadow-md">
                                            <button
                                                type="button"
                                                aria-label="Zoom out"
                                                onClick={zoomOut}
                                                className="rounded-md p-1.5 text-muted-foreground hover:text-foreground"
                                            >
                                                <ZoomOut
                                                    size={15}
                                                    aria-hidden="true"
                                                />
                                            </button>
                                            <button
                                                type="button"
                                                aria-label="Fit to window"
                                                onClick={fitToCanvas}
                                                className="rounded-md p-1.5 text-muted-foreground hover:text-foreground"
                                            >
                                                <Maximize2
                                                    size={15}
                                                    aria-hidden="true"
                                                />
                                            </button>
                                            <button
                                                type="button"
                                                aria-label="Zoom in"
                                                onClick={zoomIn}
                                                className="rounded-md p-1.5 text-muted-foreground hover:text-foreground"
                                            >
                                                <ZoomIn
                                                    size={15}
                                                    aria-hidden="true"
                                                />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}

                            {shownPlayer && (
                                <div className="absolute bottom-4 left-1/2 z-10 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center rounded-full border border-border bg-card shadow-lg">
                                    <button
                                        type="button"
                                        aria-label="Previous player"
                                        onClick={() => stepPlayer(-1)}
                                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-foreground/10"
                                    >
                                        <ChevronLeft size={18} />
                                    </button>
                                    <p
                                        aria-live="polite"
                                        // One width for every name, so the arrows stay under the finger.
                                        className="w-56 min-w-0 truncate text-center text-sm font-semibold text-foreground"
                                    >
                                        {shownPlayer.name || 'No name'}{' '}
                                        <span className="font-normal text-muted-foreground">
                                            {shownPlayer.size || 'no size'} ·{' '}
                                            {teamRows.indexOf(shownRow ?? 0) +
                                                1}{' '}
                                            of {teamRows.length}
                                        </span>
                                    </p>
                                    <button
                                        type="button"
                                        aria-label="Next player"
                                        onClick={() => stepPlayer(1)}
                                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-foreground/10"
                                    >
                                        <ChevronRight size={18} />
                                    </button>
                                </div>
                            )}

                            {placing && (
                                <p
                                    role="status"
                                    className="absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold whitespace-nowrap text-foreground shadow-xl"
                                >
                                    Placing your file on the shirt…
                                </p>
                            )}

                            {draft.left && !placing && (
                                <section
                                    aria-labelledby="draft-title"
                                    className="absolute top-3 right-3 z-20 max-w-64 rounded-xl border border-border bg-card p-3 text-xs text-foreground shadow-xl"
                                >
                                    <h2
                                        id="draft-title"
                                        className="text-sm font-bold"
                                    >
                                        Carry on with your last design?
                                    </h2>
                                    <p className="mt-1 text-muted-foreground">
                                        You left one here without saving it.
                                    </p>
                                    <div className="mt-2 flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                applyLook(draft.left!);
                                                draft.dismiss();
                                            }}
                                            className="min-h-9 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground"
                                        >
                                            Bring it back
                                        </button>
                                        <button
                                            type="button"
                                            onClick={draft.forget}
                                            className="min-h-9 rounded-md border border-border px-3 text-xs font-semibold text-foreground hover:bg-foreground/10"
                                        >
                                            Start fresh
                                        </button>
                                    </div>
                                </section>
                            )}

                            {!hintSeen && !draft.left && !placing && (
                                <div
                                    role="note"
                                    className="pointer-events-auto absolute top-3 right-3 z-20 max-w-60 rounded-xl border border-border bg-card p-3 text-xs text-foreground shadow-xl"
                                >
                                    <p className="font-bold">Start here</p>
                                    <p className="mt-1 text-muted-foreground">
                                        Pick a style, then change the colours of
                                        each part. Background adds a pattern;
                                        Front art adds text or a logo.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={dismissHint}
                                        className="mt-2 rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
                                    >
                                        Got it
                                    </button>
                                </div>
                            )}

                            {state.viewMode === '2d' &&
                                part.kind === 'art' &&
                                selectedElement &&
                                elementOnPanel(
                                    selectedElement,
                                    state.activeView,
                                ) && (
                                    <LayerSheet
                                        element={selectedElement}
                                        zones={activeZones}
                                        onLive={updateElementLive}
                                        onCommit={updateElement}
                                        onDuplicate={duplicateElement}
                                        onDelete={deleteElement}
                                        onClose={() => selectElement(null)}
                                        onPlaceInZone={placeInZone}
                                        onHoverZone={setHoverZone}
                                        onFineTune={() =>
                                            setFineTune((value) => !value)
                                        }
                                        fineTuneOpen={fineTune}
                                    />
                                )}
                        </div>

                        <PartList
                            orientation="row"
                            parts={parts}
                            activeId={part.id}
                            colours={partSwatches}
                            counts={partCounts}
                            onPick={pickPart}
                        />

                        <ChoiceTray
                            part={part}
                            template={template}
                            shirtColor={state.shirtColor}
                            partColors={state.partColors}
                            onPartColor={setPartColor}
                            onApplyLook={handleApplyLook}
                            background={background}
                            backgroundHidden={backgroundHidden}
                            onBackground={setBackground}
                            layers={layers}
                            selectedId={state.selectedId}
                            activeView={state.activeView}
                            onView={setActiveView}
                            onSelect={selectElement}
                            onAddText={() => {
                                setViewMode('2d');
                                addText('Your text');
                            }}
                            onAddImage={(src, name) => {
                                setViewMode('2d');
                                addImage(src, name, {
                                    onError: () =>
                                        showToast(
                                            `${name} could not be opened. Try saving it as a PNG or JPG.`,
                                            'error',
                                        ),
                                });
                            }}
                            onWrongFile={(message) =>
                                showToast(message, 'error')
                            }
                            onAddShape={addShape}
                            onAddLine={addLine}
                            stickers={stickers}
                            onAddSticker={addSticker}
                            kit={teamKitOf(state.elements)}
                            onAddTeamKit={handleTeamKit}
                            team={team}
                            onTeam={handleTeam}
                            shownRow={shownRow}
                            onShowRow={setAskedRow}
                        />
                    </main>

                    {fineTune && (
                        <RightSidebar
                            elements={artwork}
                            selectedElement={selectedElement}
                            selectedId={state.selectedId}
                            showLayers
                            onClose={() => setFineTune(false)}
                            onUpdate={(id, attrs) =>
                                updateElement(
                                    id,
                                    attrs,
                                    Object.keys(attrs).join(),
                                )
                            }
                            onRecolour={handleRecolour}
                            onSay={showToast}
                            onDelete={deleteElement}
                            onDuplicate={duplicateElement}
                            onBringForward={bringForward}
                            onSendBackward={sendBackward}
                            onBringToFront={bringToFront}
                            onSendToBack={sendToBack}
                            onFlipH={flipHorizontal}
                            onFlipV={flipVertical}
                            onAlign={alignElement}
                            onToggleLock={toggleLock}
                            onToggleVisibility={toggleVisibility}
                            onRename={renameElement}
                            onSelect={handleSelectLayer}
                            activeView={state.activeView}
                            panels={patternViews}
                            zones={activeZones}
                            onCopyToPanel={copyToPanel}
                            onPlaceInZone={placeInZone}
                            onHoverZone={setHoverZone}
                        />
                    )}
                </div>

                {dialog === 'shortcuts' && (
                    <KeyboardShortcutsPanel onClose={closeDialog} />
                )}

                {dialog === 'showcase' && (
                    <StudioShowcaseModal
                        designName={designName}
                        elements={state.elements}
                        template={template}
                        shirtColor={state.shirtColor}
                        partColors={state.partColors}
                        designUrl={state.live3dDataUrl}
                        modelPath={garmentModel}
                        collarUrl={collarUrl}
                        onClose={closeDialog}
                        onDownloadSheet={() => handleExport('png')}
                    />
                )}

                {dialog === 'check' && (
                    <PreflightInspectorModal
                        elements={state.elements}
                        template={template}
                        shirtColor={state.shirtColor}
                        partColors={state.partColors}
                        onClose={closeDialog}
                        onFocusElement={handleSelectLayer}
                    />
                )}

                {/* Toast notification */}
                {toast && (
                    <div
                        className={`designer-toast designer-toast--${toast.type}`}
                        role="status"
                        aria-live="polite"
                    >
                        <span className="designer-toast-icon">
                            {toast.type === 'success'
                                ? '✓'
                                : toast.type === 'error'
                                  ? '✕'
                                  : 'ℹ'}
                        </span>
                        {toast.message}
                    </div>
                )}
            </div>
        </>
    );
}
