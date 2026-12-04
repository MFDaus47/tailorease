import { panelById } from '@/lib/garment-template';
import type { GarmentTemplate, Panel, PanelId } from '@/lib/garment-template';
import { elementBoxMm, lengthMm } from '@/lib/legacy-units';
import type {
    DesignElement,
    LineElement,
    ShapeElement,
    TextElement,
} from '@/types/designer';

/** Fit a pattern piece on the screen. The long side stays a comfortable editing size. */
export function panelStage(
    panel: Panel,
    longSide = 480,
): { width: number; height: number; scale: number } {
    const aspect = panel.widthMm / Math.max(panel.heightMm, 1);
    const width =
        aspect >= 1 ? longSide : Math.max(1, Math.round(longSide * aspect));
    const height =
        aspect >= 1 ? Math.max(1, Math.round(longSide / aspect)) : longSide;

    return { width, height, scale: width / panel.widthMm };
}

export function safeFrame(panel: Panel): {
    x: number;
    y: number;
    width: number;
    height: number;
} {
    return {
        x: panel.safeMm,
        y: panel.safeMm,
        width: Math.max(8, panel.widthMm - panel.safeMm * 2),
        height: Math.max(8, panel.heightMm - panel.safeMm * 2),
    };
}

/**
 * Turn an older stage-pixel element into millimetres on its pattern piece.
 * Older elements turned and flipped on their top-left corner (except circles, triangles, and stars);
 * millimetre elements pivot on their centre, so the position is moved to keep the same picture.
 */
export function legacyToMm(
    element: DesignElement,
    panel: Panel,
): DesignElement {
    if (element.units === 'mm') {
        return element;
    }

    const box = elementBoxMm(element, panel);
    const placed = {
        ...element,
        units: 'mm' as const,
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
    };
    const cornerPivot = !(
        element.type === 'shape' &&
        (element.shapeType === 'circle' ||
            element.shapeType === 'triangle' ||
            element.shapeType === 'star')
    );

    if (
        cornerPivot &&
        (element.rotation ||
            (element.scaleX ?? 1) !== 1 ||
            (element.scaleY ?? 1) !== 1)
    ) {
        const angle = ((element.rotation || 0) * Math.PI) / 180;
        const dx = (element.scaleX ?? 1) * (box.width / 2);
        const dy = (element.scaleY ?? 1) * (box.height / 2);
        const centreX = box.x + dx * Math.cos(angle) - dy * Math.sin(angle);
        const centreY = box.y + dx * Math.sin(angle) + dy * Math.cos(angle);

        placed.x = centreX - box.width / 2;
        placed.y = centreY - box.height / 2;
    }

    if (placed.type === 'text') {
        const text = placed as TextElement;

        return {
            ...text,
            fontSize: lengthMm(element, panel, text.fontSize),
            letterSpacing: lengthMm(
                element,
                panel,
                text.letterSpacing || 0,
                'x',
            ),
            strokeWidth: lengthMm(element, panel, text.strokeWidth || 0),
            shadowBlur: lengthMm(element, panel, text.shadowBlur || 0),
            shadowOffsetX: lengthMm(
                element,
                panel,
                text.shadowOffsetX || 0,
                'x',
            ),
            shadowOffsetY: lengthMm(element, panel, text.shadowOffsetY || 0),
        };
    }

    if (placed.type === 'shape') {
        const shape = placed as ShapeElement;

        return {
            ...shape,
            strokeWidth: lengthMm(element, panel, shape.strokeWidth),
            cornerRadius: lengthMm(
                element,
                panel,
                shape.cornerRadius || 0,
                'x',
            ),
            shadowBlur: lengthMm(element, panel, shape.shadowBlur || 0),
        };
    }

    if (placed.type === 'line') {
        const line = placed as LineElement;

        return {
            ...line,
            strokeWidth: lengthMm(element, panel, line.strokeWidth),
            points: (line.points || []).map((value, index) =>
                lengthMm(element, panel, value, index % 2 === 0 ? 'x' : 'y'),
            ),
            dash: (line.dash || []).map((value) =>
                lengthMm(element, panel, value, 'x'),
            ),
        };
    }

    return placed;
}

export function toMillimetres(
    elements: DesignElement[],
    template: GarmentTemplate,
): DesignElement[] {
    if (elements.every((element) => element.units === 'mm')) {
        return elements;
    }

    return elements.map((element) =>
        legacyToMm(element, panelFor(element, template)),
    );
}

/** The piece an element belongs to. The oldest saves used one shared "sleeve", which is the left piece. */
export function pieceIdOf(element: DesignElement): PanelId {
    const id = (element.panel as string | undefined) ?? 'front';

    return (id === 'sleeve' ? 'sleeve_left' : id) as PanelId;
}

export function panelFor(
    element: DesignElement,
    template: GarmentTemplate,
): Panel {
    return (
        panelById(template, pieceIdOf(element)) ??
        panelById(template, 'front') ??
        template.panels[0]
    );
}

/** Keep a box's centre inside the piece so a pasted or mirrored element is never lost off the edge. */
export function clampIntoPanel<
    T extends { x: number; y: number; width: number; height: number },
>(box: T, panel: Panel): T {
    const x = Math.min(
        Math.max(box.x, -box.width / 2 + 4),
        panel.widthMm - box.width / 2 - 4,
    );
    const y = Math.min(
        Math.max(box.y, -box.height / 2 + 4),
        panel.heightMm - box.height / 2 - 4,
    );

    return { ...box, x, y };
}
