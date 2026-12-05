import { Head, router, usePage } from '@inertiajs/react';
import {
    useEffect,
    useCallback,
    useLayoutEffect,
    useMemo,
    useState,
    useRef,
} from 'react';
import type { LibrarySticker } from '../components/designer/AssetLibrary';
import CanvasToolbar from '../components/designer/CanvasToolbar';
import DesignCanvas from '../components/designer/DesignCanvas';
import KeyboardShortcutsPanel from '../components/designer/KeyboardShortcutsPanel';
import LeftSidebar from '../components/designer/LeftSidebar';
import MultiSidePreviewDock from '../components/designer/MultiSidePreviewDock';
import PreflightInspectorModal from '../components/designer/PreflightInspectorModal';
import RightSidebar from '../components/designer/RightSidebar';
import Studio3DLiveView from '../components/designer/Studio3DLiveView';
import StudioShowcaseModal from '../components/designer/StudioShowcaseModal';
import Topbar from '../components/designer/Topbar';
import { useDesigner } from '../hooks/use-designer';
import type { StickerRecord } from '../hooks/use-designer';
import { composeDesignerPreview } from '../lib/designer-atlas';
import { ensureFonts, textFamilies } from '../lib/designer-fonts';
import {
    loadGarmentTemplate,
    modelForProduct,
    productTypeForModel,
} from '../lib/garment-template';
import type { GarmentTemplate, Panel, PanelId } from '../lib/garment-template';
import { pieceIdOf } from '../lib/panel-space';
import { zonesFor } from '../lib/placement-zones';
import {
    designFromElements,
    elementOnPanel,
    PANEL_VIEWS,
} from '../lib/production-doc';
import { buildElementLayoutSvg } from '../lib/production-export';
import type { DesignElement, ProductType } from '../types/designer';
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
    elements: DesignElement[];
    preview: string;
    orderId: string | null;
};

export default function DesignerPage({ onSave }: DesignerPageProps) {
    const { url, props } = usePage<{
        stickers?: LibrarySticker[];
        design?: SavedDesign | null;
        returnTo?: string;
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
    const raster = searchParams.get('raster');
    const rasterPlaced = useRef(false);

    const [isSaving, setIsSaving] = useState(false);
    const [toast, setToast] = useState<{
        message: string;
        type: 'success' | 'error' | 'info';
    } | null>(null);
    const [showShortcutsModal, setShowShortcutsModal] = useState(false);
    const [showShowcaseModal, setShowShowcaseModal] = useState(false);
    const [showPreflightModal, setShowPreflightModal] = useState(false);

    // Collapsible Sidebars State for extra workspace room
    const [leftCollapsed, setLeftCollapsed] = useState(false);
    const [rightCollapsed, setRightCollapsed] = useState(false);
    const [collarUrl, setCollarUrl] = useState<string | null>(null);
    const [panelPreviews, setPanelPreviews] = useState<
        Partial<Record<PanelId, string>>
    >({});
    const [template, setTemplate] = useState<GarmentTemplate | null>(null);
    const previewToken = useRef(0);
    const panelRef = useRef<Panel | null>(null);
    const templateRef = useRef<GarmentTemplate | null>(null);
    const [showGuides, setShowGuides] = useState(false);
    const [hoverZone, setHoverZone] = useState<string | null>(null);
    const [showCutPreview, setShowCutPreview] = useState(true);

    const {
        state,
        stageRef,
        selectedElement,
        addText,
        addShape,
        addSticker,
        addImage,
        addLine,
        loadFullTemplate,
        updateElement,
        updateElementLive,
        deleteElement,
        selectElement,
        renameElement,
        setViewMode,
        setProductType,
        setShirtColor,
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
        toggleSnap,
        updateLive3dTexture,
        migrateElements,
        undo,
        redo,
        canUndo,
        canRedo,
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
            setToast({ message: msg, type });
            setTimeout(() => setToast(null), 3000);
        },
        [],
    );

    useEffect(() => {
        if (!raster || rasterPlaced.current) {
            return;
        }

        if (
            !raster.startsWith('/storage/') &&
            !raster.startsWith('/designs/previews/') &&
            !raster.startsWith('/templates/')
        ) {
            return;
        }

        rasterPlaced.current = true;
        addImage(raster, 'Uploaded artwork');
    }, [addImage, raster]);

    const garmentModel = modelForProduct(state.productType, modelPath);
    const activePanel =
        template?.panels.find((item) => item.id === state.activeView) ?? null;
    useLayoutEffect(() => {
        panelRef.current = activePanel;
        templateRef.current = template;
    }, [activePanel, template]);
    const patternViews = template
        ? template.panels.map((item) => ({ id: item.id, label: item.label }))
        : PANEL_VIEWS;
    const panelCounts = useMemo(() => {
        const counts: Partial<Record<PanelId, number>> = {};

        for (const view of patternViews) {
            counts[view.id] = state.elements.filter(
                (element) =>
                    element.visible && elementOnPanel(element, view.id),
            ).length;
        }

        return counts;
    }, [patternViews, state.elements]);
    const activeZones = useMemo(
        () => (activePanel ? zonesFor(activePanel) : []),
        [activePanel],
    );

    // Layers from every piece share one list, so picking one jumps to the piece it belongs to.
    const handleSelectLayer = useCallback(
        (id: string | null) => {
            if (id) {
                const element = state.elements.find((item) => item.id === id);

                if (element && !elementOnPanel(element, state.activeView)) {
                    setActiveView(pieceIdOf(element));
                }
            }

            selectElement(id);
        },
        [state.elements, state.activeView, setActiveView, selectElement],
    );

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

    // Paint every panel into the same sheet an uploaded print file uses, then put that on the shirt.
    const sync3dTexture = useCallback(() => {
        const token = previewToken.current + 1;
        previewToken.current = token;

        void loadGarmentTemplate(garmentModel)
            .then((template) =>
                composeDesignerPreview(
                    template,
                    state.elements,
                    state.shirtColor,
                ),
            )
            .then((preview) => {
                if (token !== previewToken.current) {
                    return;
                }

                updateLive3dTexture(preview.atlas);
                setCollarUrl(preview.collar);
                setPanelPreviews(preview.panels);
            })
            .catch(() => undefined);
    }, [
        garmentModel,
        state.elements,
        state.shirtColor,
        updateLive3dTexture,
        setCollarUrl,
        setPanelPreviews,
    ]);

    useEffect(() => {
        const timer = setTimeout(() => {
            sync3dTexture();
        }, 200);

        return () => clearTimeout(timer);
    }, [sync3dTexture]);

    // ── Template loader ──────────────────────────────────────────────────────
    const handleLoadTemplate = useCallback(
        (templateType: string) => {
            loadFullTemplate(templateType);
            showToast(
                `Loaded ${templateType.toUpperCase()} Pro Template!`,
                'success',
            );
        },
        [loadFullTemplate, showToast],
    );

    // ── Keyboard shortcuts ───────────────────────────────────────────────────
    useEffect(() => {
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
                            state.elements,
                            state.shirtColor,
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
        [garmentModel, showToast, state.elements, state.shirtColor],
    );

    const handleBack = useCallback(() => {
        window.history.back();
    }, []);

    // ── Save design ──────────────────────────────────────────────────────────
    const savingRef = useRef(false);
    const handleSave = useCallback(async () => {
        // Ctrl+S, a double click, or a slow atlas must not post the design twice.
        if (savingRef.current) {
            return;
        }

        if (!state.elements.some((element) => element.visible)) {
            showToast('Add some artwork before saving.', 'info');

            return;
        }

        savingRef.current = true;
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
            );
            previewUrl = preview.atlas;

            // The shop layout is a bonus: if it cannot be built, the design still saves with its atlas.
            try {
                await ensureFonts(textFamilies(state.elements));
                const svg = buildElementLayoutSvg(
                    template,
                    state.elements,
                    state.shirtColor,
                );

                if (svg.length < 1500000) {
                    printSvg = svg;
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
                elements: JSON.parse(JSON.stringify(state.elements)),
                production: designFromElements(garmentModel, null),
                preview: previewUrl,
                preview_layout: 'sheet',
                print_svg: printSvg,
                order_id: searchParams.get('order'),
                return: props.returnTo ?? '/order-form',
            },
            {
                onSuccess: () => {
                    onSave?.(previewUrl);
                    showToast('Design saved.', 'success');
                },
                onError: () =>
                    showToast('The design could not be saved.', 'error'),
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
        state.elements,
        props.returnTo,
        onSave,
        showToast,
        searchParams,
        setIsSaving,
    ]);

    // ── More shortcuts: save, zoom, copy and paste, layer cycling, jump to a piece ─────
    useEffect(() => {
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
                setShowShortcutsModal(true);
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
    ]);

    const handleUpdateCommit = useCallback(
        (id: string, attrs: Partial<DesignElement>) => {
            updateElement(id, attrs);
        },
        [updateElement],
    );

    return (
        <>
            <Head title={`${designName} - TailorEase Studio Pro`} />

            {/* Full Bleed Viewport Container (fixed inset-0 z-50 bg-slate-950) */}
            <div className="designer-root fixed inset-0 z-50 flex h-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
                <h1 className="sr-only">TailorEase Studio Pro Designer</h1>

                {/* Master Topbar */}
                <Topbar
                    designName={designName}
                    garmentLabel={modelPath ? designName : null}
                    viewMode={state.viewMode}
                    productType={state.productType}
                    elementCount={state.elements.length}
                    canUndo={canUndo}
                    canRedo={canRedo}
                    zoom={state.zoom}
                    showGrid={state.showGrid}
                    snapEnabled={state.snapEnabled}
                    onBack={handleBack}
                    onViewModeChange={setViewMode}
                    onProductTypeChange={setProductType}
                    onUndo={undo}
                    onRedo={redo}
                    onZoomIn={zoomIn}
                    onZoomOut={zoomOut}
                    onFitToCanvas={fitToCanvas}
                    onToggleGrid={toggleGrid}
                    onToggleSnap={toggleSnap}
                    onOpenShortcuts={() => setShowShortcutsModal(true)}
                    onOpenShowcase={() => setShowShowcaseModal(true)}
                    onOpenPreflight={() => setShowPreflightModal(true)}
                    onExport={handleExport}
                    onSave={handleSave}
                    isSaving={isSaving}
                />

                <div className="designer-workspace relative flex flex-1 overflow-hidden">
                    {/* Left Sidebar Tools & Graphics */}
                    <LeftSidebar
                        shirtColor={state.shirtColor}
                        isCollapsed={leftCollapsed}
                        onToggleCollapse={() =>
                            setLeftCollapsed(!leftCollapsed)
                        }
                        onColorChange={setShirtColor}
                        onAddText={addText}
                        onAddShape={addShape}
                        stickers={stickers}
                        onAddSticker={addSticker}
                        onAddImage={addImage}
                        onAddLine={addLine}
                        onLoadTemplate={handleLoadTemplate}
                    />

                    {/* Main Canvas Viewport Area */}
                    <main
                        className="designer-canvas-area relative flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-950"
                        role="main"
                        aria-label="Design canvas"
                    >
                        {state.viewMode !== '3d' && (
                            <CanvasToolbar
                                views={patternViews}
                                activeView={state.activeView}
                                counts={panelCounts}
                                zoom={state.zoom}
                                showGrid={state.showGrid}
                                snapEnabled={state.snapEnabled}
                                showGuides={showGuides}
                                showCutPreview={showCutPreview}
                                onViewChange={setActiveView}
                                onZoomIn={zoomIn}
                                onZoomOut={zoomOut}
                                onFit={fitToCanvas}
                                onToggleGrid={toggleGrid}
                                onToggleSnap={toggleSnap}
                                onToggleGuides={() =>
                                    setShowGuides((value) => !value)
                                }
                                onToggleCutPreview={() =>
                                    setShowCutPreview((value) => !value)
                                }
                            />
                        )}

                        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
                            {state.viewMode !== '3d' && (
                                <div
                                    className={`flex min-h-0 min-w-0 ${state.viewMode === 'split' ? 'h-1/2 lg:h-full lg:w-1/2 lg:border-r lg:border-slate-800/80' : 'h-full w-full'}`}
                                >
                                    {activePanel ? (
                                        <DesignCanvas
                                            stageRef={stageRef}
                                            elements={state.elements}
                                            selectedId={state.selectedId}
                                            shirtColor={state.shirtColor}
                                            panel={activePanel}
                                            activeView={state.activeView}
                                            zoom={state.zoom}
                                            showGrid={state.showGrid}
                                            snapEnabled={state.snapEnabled}
                                            showGuides={showGuides}
                                            showCutPreview={showCutPreview}
                                            highlightZoneId={hoverZone}
                                            onSelect={selectElement}
                                            onUpdateLive={updateElementLive}
                                            onUpdateCommit={handleUpdateCommit}
                                            onZoomChange={setZoom}
                                        />
                                    ) : (
                                        <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
                                            Loading the garment pattern…
                                        </div>
                                    )}
                                </div>
                            )}

                            {state.viewMode !== '2d' && (
                                <div
                                    className={`flex min-h-0 min-w-0 items-center justify-center ${state.viewMode === 'split' ? 'h-1/2 p-3 lg:h-full lg:w-1/2' : 'h-full w-full'}`}
                                >
                                    <Studio3DLiveView
                                        color={state.shirtColor}
                                        designUrl={state.live3dDataUrl}
                                        productType={state.productType}
                                        modelPath={garmentModel}
                                        trimColor={state.shirtColor}
                                        collarUrl={collarUrl}
                                    />
                                </div>
                            )}
                        </div>

                        {/* Live thumbnails of every piece, with the 3D switches */}
                        <MultiSidePreviewDock
                            activeView={state.activeView}
                            views={patternViews}
                            viewMode={state.viewMode}
                            shirtColor={state.shirtColor}
                            panelPreviews={panelPreviews}
                            counts={panelCounts}
                            onViewChange={setActiveView}
                            onViewModeChange={setViewMode}
                        />
                    </main>

                    {/* Right Sidebar Properties & Layers */}
                    <RightSidebar
                        elements={state.elements}
                        selectedElement={selectedElement}
                        selectedId={state.selectedId}
                        shirtColor={state.shirtColor}
                        isCollapsed={rightCollapsed}
                        onToggleCollapse={() =>
                            setRightCollapsed(!rightCollapsed)
                        }
                        onUpdate={updateElement}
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
                </div>

                {/* Shortcuts modal */}
                {showShortcutsModal && (
                    <KeyboardShortcutsPanel
                        onClose={() => setShowShortcutsModal(false)}
                    />
                )}

                {/* Studio Showcase Export modal */}
                {showShowcaseModal && (
                    <StudioShowcaseModal
                        designName={designName}
                        shirtColor={state.shirtColor}
                        designUrl={state.live3dDataUrl}
                        productType={state.productType}
                        modelPath={garmentModel}
                        collarUrl={collarUrl}
                        onClose={() => setShowShowcaseModal(false)}
                        onDownload={handleExport}
                    />
                )}

                {/* Pre-Flight Quality Inspector modal */}
                {showPreflightModal && (
                    <PreflightInspectorModal
                        elements={state.elements}
                        template={template}
                        productType={state.productType}
                        shirtColor={state.shirtColor}
                        onClose={() => setShowPreflightModal(false)}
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
