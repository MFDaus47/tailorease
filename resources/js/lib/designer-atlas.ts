import { paintBackground } from '@/lib/backgrounds/render';
import { ensureFonts, textFamilies } from '@/lib/designer-fonts';
import {
    layoutText,
    paintOrder,
    pivotOf,
    shapePolygon,
} from '@/lib/element-render';
import type { Box } from '@/lib/element-render';
import { panelById } from '@/lib/garment-template';
import type { PanelId } from '@/lib/garment-template';
import type { GarmentTemplate, Panel } from '@/lib/garment-template';
import { legacyToMm } from '@/lib/panel-space';
import { panelColor } from '@/lib/part-colors';
import type { PartColors } from '@/lib/part-colors';
import {
    rememberPatternedSleeves,
    rememberSleeveAspect,
} from '@/lib/print-sheet';
import { elementOnPanel } from '@/lib/production-doc';
import { canvasFontFor } from '@/lib/text-metrics';
import type {
    DesignElement,
    LineElement,
    ShapeElement,
    TextElement,
} from '@/types/designer';

export type DesignerAtlas = {
    atlas: string;
    collar: string | null;
    panels: Partial<Record<PanelId, string>>;
};

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

/**
 * Paints each designer panel into the same four-tile sheet an uploaded print uses:
 * front and back on the top row, sleeves on the bottom. The shirt mockup then
 * projects that sheet onto the body and the sleeve meshes.
 */
export async function composeDesignerPreview(
    template: GarmentTemplate,
    elements: DesignElement[],
    shirtColor: string,
    size = 1024,
    mime: 'image/jpeg' | 'image/png' = 'image/jpeg',
    partColors?: PartColors | null,
): Promise<DesignerAtlas> {
    await ensureFonts(textFamilies(elements));
    const images = await loadArtwork(elements);
    const color = shirtColor || '#ffffff';
    const tile = Math.max(256, Math.round(size / 2));
    const painted = new Map<PanelId, HTMLCanvasElement>();

    for (const panel of template.panels) {
        painted.set(
            panel.id,
            paintPanel(
                panel,
                elements,
                panelColor(panel.id, color, partColors),
                images,
                tile,
            ),
        );
    }

    const atlas = document.createElement('canvas');
    atlas.width = tile * 2;
    atlas.height = tile * 2;
    const context = atlas.getContext('2d');

    if (!context) {
        throw new Error('The shirt preview could not be drawn.');
    }

    context.fillStyle = color;
    context.fillRect(0, 0, atlas.width, atlas.height);
    context.imageSmoothingQuality = 'high';
    drawTile(context, painted.get('front'), 0, 0, tile);
    drawTile(context, painted.get('back'), tile, 0, tile);
    drawTile(context, painted.get('sleeve_left'), 0, tile, tile);
    drawTile(context, painted.get('sleeve_right'), tile, tile, tile);

    const url =
        mime === 'image/png'
            ? atlas.toDataURL('image/png')
            : atlas.toDataURL('image/jpeg', 0.92);
    const aspects = (['sleeve_left', 'sleeve_right'] as const)
        .map((id) => panelById(template, id))
        .filter((panel): panel is Panel => panel !== null)
        .map((panel) => panel.widthMm / Math.max(panel.heightMm, 1));

    if (aspects.length > 0) {
        rememberSleeveAspect(
            url,
            aspects.reduce((sum, value) => sum + value, 0) / aspects.length,
        );
    }

    if (
        elements.some(
            (element) =>
                element.type === 'background' &&
                element.visible &&
                elementOnPanel(element, 'sleeve_left'),
        )
    ) {
        rememberPatternedSleeves(url);
    }

    const panels: Partial<Record<PanelId, string>> = {};

    for (const [id, canvas] of painted) {
        panels[id] = thumbnail(canvas);
    }

    return {
        atlas: url,
        collar: painted.get('collar')?.toDataURL('image/jpeg', 0.92) ?? null,
        panels,
    };
}

function drawTile(
    context: CanvasRenderingContext2D,
    source: HTMLCanvasElement | undefined,
    x: number,
    y: number,
    size: number,
) {
    if (source) {
        context.drawImage(source, x, y, size, size);
    }
}

function paintPanel(
    panel: Panel,
    elements: DesignElement[],
    shirtColor: string,
    images: Map<string, HTMLImageElement>,
    longSide: number,
): HTMLCanvasElement {
    const aspect = panel.widthMm / Math.max(panel.heightMm, 1);
    const canvas = document.createElement('canvas');
    canvas.width =
        aspect >= 1 ? longSide : Math.max(1, Math.round(longSide * aspect));
    canvas.height =
        aspect >= 1 ? Math.max(1, Math.round(longSide / aspect)) : longSide;
    const context = canvas.getContext('2d');

    if (!context) {
        return canvas;
    }

    context.fillStyle = shirtColor;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    const scale = canvas.width / panel.widthMm;

    for (const element of paintOrder(elements)) {
        if (!element.visible || !elementOnPanel(element, panel.id)) {
            continue;
        }

        if (element.type === 'background') {
            context.save();
            context.scale(scale, scale);
            paintBackground(context, element, panel, shirtColor);
            context.restore();
        } else {
            drawElement(context, legacyToMm(element, panel), scale, images);
        }
    }

    return canvas;
}

/** Draw one millimetre element. `scale` is pixels per millimetre. */
function drawElement(
    context: CanvasRenderingContext2D,
    source: DesignElement,
    scale: number,
    images: Map<string, HTMLImageElement>,
) {
    // A text box is as tall as its wrapped lines, whatever height was saved with it.
    const element =
        source.type === 'text'
            ? { ...source, height: layoutText(source).height }
            : source;
    const box: Box = {
        x: element.x * scale,
        y: element.y * scale,
        width: element.width * scale,
        height: element.height * scale,
    };

    if (![box.x, box.y, box.width, box.height].every(Number.isFinite)) {
        return;
    }

    const pivot = pivotOf(element, box);

    context.save();
    context.globalAlpha = Math.min(1, Math.max(0, element.opacity ?? 1));
    context.translate(pivot.x, pivot.y);
    context.rotate(((element.rotation || 0) * Math.PI) / 180);
    context.scale(element.scaleX || 1, element.scaleY || 1);
    context.translate(-pivot.x, -pivot.y);

    if (element.type === 'text') {
        drawText(context, element, box, scale);
    } else if (element.type === 'image') {
        const image = images.get(element.src);

        if (image) {
            context.drawImage(image, box.x, box.y, box.width, box.height);
        }
    } else if (element.type === 'sticker') {
        const image = images.get(stickerUrl(element.svg));

        if (image) {
            context.drawImage(image, box.x, box.y, box.width, box.height);
        }
    } else if (element.type === 'line') {
        drawLine(context, element, box, scale);
    } else if (element.type === 'shape') {
        drawShape(context, element, box, scale);
    }

    context.restore();
}

function drawText(
    context: CanvasRenderingContext2D,
    element: TextElement,
    box: Box,
    scale: number,
) {
    const layout = layoutText(element, element.width);
    const fontPx = Math.max(1, layout.fontSize * scale);
    const lineHeight = layout.lineHeight * scale;
    const spacing = (element.letterSpacing || 0) * scale;
    const anchor =
        element.align === 'left'
            ? box.x
            : element.align === 'right'
              ? box.x + box.width
              : box.x + box.width / 2;
    const spaced = 'letterSpacing' in context;

    context.font = canvasFontFor(element, fontPx);
    context.textAlign = element.align;
    context.textBaseline = 'middle';
    context.lineJoin = 'round';
    context.miterLimit = 2;

    if (spaced) {
        (
            context as CanvasRenderingContext2D & { letterSpacing: string }
        ).letterSpacing = `${spacing}px`;
    }

    if (element.shadowBlur && element.shadowBlur > 0) {
        context.shadowColor = element.shadowColor || 'rgba(0,0,0,0.5)';
        context.shadowBlur = element.shadowBlur * scale;
        context.shadowOffsetX = (element.shadowOffsetX || 0) * scale;
        context.shadowOffsetY = (element.shadowOffsetY || 0) * scale;
    }

    const stroked = Boolean(element.stroke) && (element.strokeWidth || 0) > 0;

    layout.lines.forEach((line, index) => {
        const middle = box.y + (index + 0.5) * lineHeight;

        if (stroked) {
            context.strokeStyle = element.stroke as string;
            context.lineWidth = (element.strokeWidth || 0) * scale;
            paintLine(
                context,
                line,
                anchor,
                middle,
                spacing,
                spaced,
                element.align,
                'stroke',
            );
        }

        context.fillStyle = element.fill || '#111111';
        paintLine(
            context,
            line,
            anchor,
            middle,
            spacing,
            spaced,
            element.align,
            'fill',
        );

        if (element.textDecoration === 'underline') {
            const measured =
                context.measureText(line).width +
                (spaced ? 0 : spacing * line.length);
            const start =
                element.align === 'left'
                    ? anchor
                    : element.align === 'right'
                      ? anchor - measured
                      : anchor - measured / 2;

            context.shadowColor = 'transparent';
            context.fillRect(
                start,
                middle + layout.baselineShift * scale + fontPx * 0.08,
                measured,
                Math.max(1, fontPx / 14),
            );
        }
    });
}

/** Draw a line of text. Without native letter spacing each glyph is placed by hand. */
function paintLine(
    context: CanvasRenderingContext2D,
    line: string,
    anchor: number,
    middle: number,
    spacing: number,
    spaced: boolean,
    align: CanvasTextAlign,
    mode: 'fill' | 'stroke',
) {
    const draw = (value: string, x: number) =>
        mode === 'fill'
            ? context.fillText(value, x, middle)
            : context.strokeText(value, x, middle);

    if (spaced || !spacing) {
        draw(line, anchor);

        return;
    }

    const total = context.measureText(line).width + spacing * line.length;
    let cursor =
        align === 'left'
            ? anchor
            : align === 'right'
              ? anchor - total
              : anchor - total / 2;
    context.textAlign = 'left';

    for (const glyph of line) {
        draw(glyph, cursor);
        cursor += context.measureText(glyph).width + spacing;
    }

    context.textAlign = align;
}

function drawLine(
    context: CanvasRenderingContext2D,
    element: LineElement,
    box: Box,
    scale: number,
) {
    const points = element.points?.length
        ? element.points
        : [0, 0, element.width, 0];
    context.beginPath();

    for (let index = 0; index < points.length - 1; index += 2) {
        const pointX = box.x + points[index] * scale;
        const pointY = box.y + points[index + 1] * scale;

        if (index === 0) {
            context.moveTo(pointX, pointY);
        } else {
            context.lineTo(pointX, pointY);
        }
    }

    context.strokeStyle = element.stroke || '#111111';
    context.lineWidth = Math.max(0.5, element.strokeWidth * scale);
    context.lineCap = element.lineCap || 'round';
    context.lineJoin = element.lineJoin || 'round';
    context.setLineDash((element.dash || []).map((value) => value * scale));
    context.stroke();
}

function drawShape(
    context: CanvasRenderingContext2D,
    element: ShapeElement,
    box: Box,
    scale: number,
) {
    context.beginPath();
    const polygon = shapePolygon(element.shapeType, box.width, box.height);

    if (element.shapeType === 'circle') {
        context.ellipse(
            box.x + box.width / 2,
            box.y + box.height / 2,
            Math.max(0, box.width / 2),
            Math.max(0, box.height / 2),
            0,
            0,
            Math.PI * 2,
        );
    } else if (polygon) {
        for (let index = 0; index < polygon.length; index += 2) {
            const pointX = box.x + polygon[index];
            const pointY = box.y + polygon[index + 1];

            if (index === 0) {
                context.moveTo(pointX, pointY);
            } else {
                context.lineTo(pointX, pointY);
            }
        }

        context.closePath();
    } else {
        roundRect(
            context,
            box.x,
            box.y,
            box.width,
            box.height,
            Math.max(0, (element.cornerRadius ?? 0) * scale),
        );
    }

    if (element.fill && element.fill !== 'transparent') {
        context.fillStyle = element.fill;
        context.fill();
    }

    if (element.strokeWidth > 0 && element.stroke) {
        context.strokeStyle = element.stroke;
        context.lineWidth = Math.max(0.5, element.strokeWidth * scale);
        context.lineJoin = 'round';
        context.stroke();
    }
}

function roundRect(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
) {
    const corner = Math.min(radius, width / 2, height / 2);

    if (corner <= 0) {
        context.rect(x, y, width, height);

        return;
    }

    context.moveTo(x + corner, y);
    context.arcTo(x + width, y, x + width, y + height, corner);
    context.arcTo(x + width, y + height, x, y + height, corner);
    context.arcTo(x, y + height, x, y, corner);
    context.arcTo(x, y, x + width, y, corner);
    context.closePath();
}

function thumbnail(source: HTMLCanvasElement): string {
    const canvas = document.createElement('canvas');
    const scale = 96 / Math.max(source.width, source.height, 1);
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    canvas
        .getContext('2d')
        ?.drawImage(source, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL('image/jpeg', 0.72);
}

async function loadArtwork(
    elements: DesignElement[],
): Promise<Map<string, HTMLImageElement>> {
    const urls = new Set<string>();

    for (const element of elements) {
        if (!element.visible) {
            continue;
        }

        if (element.type === 'image' && element.src) {
            urls.add(element.src);
        }

        if (element.type === 'sticker' && element.svg.includes('<svg')) {
            urls.add(stickerUrl(element.svg));
        }
    }

    const loaded = new Map<string, HTMLImageElement>();
    await Promise.all(
        [...urls].map(async (url) => {
            const image = await loadImage(url);

            if (image) {
                loaded.set(url, image);
            }
        }),
    );

    return loaded;
}

function stickerUrl(svg: string): string {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function loadImage(src: string): Promise<HTMLImageElement | null> {
    const existing = imageCache.get(src);

    if (existing) {
        return existing;
    }

    const pending = new Promise<HTMLImageElement | null>((resolve) => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => resolve(image);
        image.onerror = () => {
            // Do not remember a failure, so the next paint can try again.
            imageCache.delete(src);
            resolve(null);
        };
        image.src = src;
    });

    // A few large uploads should not pile up for the whole session.
    if (imageCache.size >= 24) {
        imageCache.delete(imageCache.keys().next().value as string);
    }

    imageCache.set(src, pending);

    return pending;
}
