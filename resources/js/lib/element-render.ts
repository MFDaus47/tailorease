import { canvasFontFor } from '@/lib/text-metrics';
import type { DesignElement, ShapeType, TextElement } from '@/types/designer';

/**
 * Geometry shared by the 2D editor, the 3D print atlas, and the shop SVG.
 * Every renderer asks these helpers for line breaks, outlines, and pivots, so
 * what the customer sees on the canvas is what the printer cuts and prints.
 */

export type Box = { x: number; y: number; width: number; height: number };

export const DEFAULT_LINE_HEIGHT = 1.2;

/**
 * Where an element turns and flips: its centre. Callers pass millimetre elements; older
 * stage-pixel designs go through `legacyToMm` first, which moves them to this pivot.
 */
export function pivotOf(
    _element: DesignElement,
    box: Box,
): { x: number; y: number } {
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Layers from the bottom up. A background is always under the artwork, wherever it sits in the list. */
export function paintOrder(elements: DesignElement[]): DesignElement[] {
    const isUnder = (element: DesignElement) => element.type === 'background';

    return [
        ...elements.filter(isUnder),
        ...elements.filter((element) => !isUnder(element)),
    ];
}

/** The outline of a shape inside its box, as flat x,y pairs. Null for a rectangle or ellipse. */
export function shapePolygon(
    type: ShapeType,
    width: number,
    height: number,
): number[] | null {
    let unit: number[];

    switch (type) {
        case 'triangle':
            unit = [0.5, 0, 1, 1, 0, 1];
            break;
        case 'diamond':
            unit = [0.5, 0, 1, 0.5, 0.5, 1, 0, 0.5];
            break;
        case 'hexagon':
            unit = [0.25, 0, 0.75, 0, 1, 0.5, 0.75, 1, 0.25, 1, 0, 0.5];
            break;
        case 'star':
            unit = starUnit();
            break;
        default:
            return null;
    }

    return unit.map(
        (value, index) => value * (index % 2 === 0 ? width : height),
    );
}

function starUnit(): number[] {
    const raw: Array<[number, number]> = [];

    for (let point = 0; point < 10; point += 1) {
        const radius = point % 2 === 0 ? 1 : 0.42;
        const angle = -Math.PI / 2 + (point * Math.PI) / 5;
        raw.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
    }

    const minX = Math.min(...raw.map((p) => p[0]));
    const maxX = Math.max(...raw.map((p) => p[0]));
    const minY = Math.min(...raw.map((p) => p[1]));
    const maxY = Math.max(...raw.map((p) => p[1]));

    return raw.flatMap(([x, y]) => [
        (x - minX) / (maxX - minX),
        (y - minY) / (maxY - minY),
    ]);
}

export function displayText(element: TextElement): string {
    if (element.textTransform === 'uppercase') {
        return element.text.toUpperCase();
    }

    if (element.textTransform === 'lowercase') {
        return element.text.toLowerCase();
    }

    return element.text;
}

export type TextLayout = {
    lines: string[];
    fontSize: number;
    /** Height of one line in millimetres. */
    lineHeight: number;
    /** Height of the whole block in millimetres. */
    height: number;
    /** Width of the longest line in millimetres. A box wider than this is empty space. */
    width: number;
    /** How far the alphabetic baseline sits below the middle of a line, in millimetres. */
    baselineShift: number;
};

let scratch: CanvasRenderingContext2D | null | undefined;

function measurer(): CanvasRenderingContext2D | null {
    if (scratch === undefined) {
        scratch =
            typeof document === 'undefined'
                ? null
                : document.createElement('canvas').getContext('2d');
    }

    return scratch;
}

const REFERENCE_PX = 100;

/** Break a text element into lines for its width. The same breaks are used everywhere. */
export function layoutText(
    element: TextElement,
    width = element.width,
): TextLayout {
    const fontSize = Math.max(0.5, element.fontSize || 1);
    const lineHeight = fontSize * (element.lineHeight || DEFAULT_LINE_HEIGHT);
    const text = displayText(element);
    const context = measurer();

    if (!context) {
        const lines = text.split('\n');

        return {
            lines,
            fontSize,
            lineHeight,
            height: lines.length * lineHeight,
            width: element.width,
            baselineShift: fontSize * 0.35,
        };
    }

    context.font = canvasFontFor(element, REFERENCE_PX);
    const unit = REFERENCE_PX / fontSize;
    const spacing = (element.letterSpacing || 0) * unit;
    const limit = Math.max(1, width) * unit;
    const measure = (value: string) =>
        context.measureText(value).width + spacing * value.length;
    const lines: string[] = [];

    for (const paragraph of text.split('\n')) {
        let line = '';

        for (const word of paragraph.split(' ')) {
            const candidate = line ? `${line} ${word}` : word;

            if (line && measure(candidate) > limit) {
                lines.push(line);
                line = word;
            } else {
                line = candidate;
            }

            while (
                !line.includes(' ') &&
                line.length > 1 &&
                measure(line) > limit
            ) {
                let cut = line.length - 1;

                while (cut > 1 && measure(line.slice(0, cut)) > limit) {
                    cut -= 1;
                }

                lines.push(line.slice(0, cut));
                line = line.slice(cut);
            }
        }

        lines.push(line);
    }

    const probe = context.measureText('Hg');
    const ascent = probe.fontBoundingBoxAscent;
    const descent = probe.fontBoundingBoxDescent;
    const shiftEm =
        Number.isFinite(ascent) && Number.isFinite(descent)
            ? (ascent - descent) / 2 / REFERENCE_PX
            : 0.35;

    return {
        lines,
        fontSize,
        lineHeight,
        height: lines.length * lineHeight,
        width: Math.max(0, ...lines.map(measure)) / unit,
        baselineShift: shiftEm * fontSize,
    };
}

/** The pieces a renderer needs to turn an element about its pivot. */
export function transformOf(
    element: DesignElement,
    box: Box,
): {
    pivotX: number;
    pivotY: number;
    rotation: number;
    scaleX: number;
    scaleY: number;
} {
    const pivot = pivotOf(element, box);

    return {
        pivotX: pivot.x,
        pivotY: pivot.y,
        rotation: element.rotation || 0,
        scaleX: element.scaleX || 1,
        scaleY: element.scaleY || 1,
    };
}
