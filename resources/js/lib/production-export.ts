import { backgroundMarkup } from '@/lib/backgrounds/render';
import { fontStack } from '@/lib/designer-fonts';
import {
    layoutText,
    paintOrder,
    pivotOf,
    shapePolygon,
} from '@/lib/element-render';
import type { Box } from '@/lib/element-render';
import { panelById, panelFit } from '@/lib/garment-template';
import type { GarmentTemplate, Panel, PanelRect } from '@/lib/garment-template';
import { elementBoxMm, lengthMm, PRINT_ZONE } from '@/lib/legacy-units';
import { bleedPath } from '@/lib/outline-geometry';
import { legacyToMm } from '@/lib/panel-space';
import { panelColor } from '@/lib/part-colors';
import type { PartColors } from '@/lib/part-colors';
import type { PixelRect } from '@/lib/print-atlas';
import { ATLAS_SIZE } from '@/lib/print-atlas';
import { printPicture } from '@/lib/print-picture';
import { elementOnPanel, placementOf, toSheetEdit } from '@/lib/production-doc';
import type { ProductionDesign } from '@/lib/production-doc';
import type { Placement, SheetEdit } from '@/lib/sheet-edit';
import { renderSheet } from '@/lib/sheet-paint';
import { kitLineOf, letterRoom } from '@/lib/team-kit';
import type {
    ArtOrigin,
    DesignElement,
    LineElement,
    ShapeElement,
    StickerElement,
    TextElement,
} from '@/types/designer';

export { elementBoxMm, lengthMm, PRINT_ZONE };

const EXPORT_SIZES = [2048, 1536, 1024];
const MAX_BYTES = 18 * 1024 * 1024;

const PRINT_NOTE =
    'Panels are a nominal size M pattern at 100% millimetre scale. The artwork runs out to the black outline, which is the bleed edge. Cut on the red dashed line. Blue is the safe inset. The back panel is stored as printed; the mockup mirrors it onto the garment. When a vector file was uploaded, that file is the authoritative production art and this layout is the placement reference.';

type SheetSource = CanvasImageSource & { width: number; height: number };

type Slot = {
    panel: Panel;
    href: string;
};

export type PanelFile = {
    id: string;
    label: string;
    svg: Blob;
};

export type ProductionFiles = {
    painted: Blob;
    svg: Blob;
    front: Blob;
    back: Blob;
    panels: PanelFile[];
    edit: SheetEdit;
    doc: ProductionDesign;
};

export async function exportProductionFiles(
    image: SheetSource,
    boxes: { left: PixelRect; right: PixelRect },
    design: ProductionDesign,
    template: GarmentTemplate,
): Promise<ProductionFiles> {
    let last: ProductionFiles | null = null;

    for (const size of EXPORT_SIZES) {
        last = await buildFiles(image, boxes, design, template, size);
        const largestPanel = last.panels.reduce(
            (sizeOnDisk, panel) => Math.max(sizeOnDisk, panel.svg.size),
            0,
        );

        if (
            last.painted.size <= MAX_BYTES &&
            last.svg.size <= MAX_BYTES &&
            last.front.size <= MAX_BYTES &&
            last.back.size <= MAX_BYTES &&
            largestPanel <= MAX_BYTES
        ) {
            return last;
        }
    }

    if (!last) {
        throw new Error('The print file could not be encoded.');
    }

    return last;
}

export function renderPlacedPanel(
    image: SheetSource,
    panel: Panel,
    placement: Placement,
    outputWidth: number,
): HTMLCanvasElement {
    const outputHeight = Math.max(
        1,
        Math.round(outputWidth * (panel.heightMm / panel.widthMm)),
    );
    const canvas = document.createElement('canvas');
    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const context = canvas.getContext('2d');

    if (!context) {
        return canvas;
    }

    const cover = Math.max(
        outputWidth / Math.max(image.width, 1),
        outputHeight / Math.max(image.height, 1),
    );
    const drawW = image.width * cover * placement.scale;
    const drawH = image.height * cover * placement.scale;
    const panX = (placement.panX / ATLAS_SIZE) * outputWidth;
    const panY = (placement.panY / ATLAS_SIZE) * outputWidth;

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, outputWidth, outputHeight);
    context.save();
    context.translate(outputWidth / 2 + panX, outputHeight / 2 + panY);
    context.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
    context.restore();

    return canvas;
}

export function averageColor(canvas: HTMLCanvasElement): string {
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (!context || canvas.width < 1 || canvas.height < 1) {
        return '#ffffff';
    }

    let red = 0;
    let green = 0;
    let blue = 0;
    let count = 0;
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);

    for (let index = 0; index < data.length; index += 4 * 24) {
        const alpha = data[index + 3];

        if (
            alpha < 16 ||
            (data[index] > 245 &&
                data[index + 1] > 245 &&
                data[index + 2] > 245)
        ) {
            continue;
        }

        red += data[index];
        green += data[index + 1];
        blue += data[index + 2];
        count += 1;
    }

    if (count === 0) {
        return '#ffffff';
    }

    const channel = (value: number) =>
        Math.round(value / count)
            .toString(16)
            .padStart(2, '0');

    return `#${channel(red)}${channel(green)}${channel(blue)}`;
}

export function buildElementLayoutSvg(
    template: GarmentTemplate,
    elements: DesignElement[],
    shirtColor: string,
    partColors?: PartColors | null,
): string {
    const slots: Array<Slot & { markup: string }> = template.panels.map(
        (panel) => ({
            panel,
            href: '',
            markup: panelMarkup(
                panel,
                elements.filter(
                    (element) =>
                        element.visible && elementOnPanel(element, panel.id),
                ),
                panelColor(panel.id, shirtColor, partColors),
            ),
        }),
    );

    return layoutSvg(slots, true);
}

async function buildFiles(
    image: SheetSource,
    boxes: { left: PixelRect; right: PixelRect },
    design: ProductionDesign,
    template: GarmentTemplate,
    size: number,
): Promise<ProductionFiles> {
    const edit = toSheetEdit(design);
    const atlas = renderSheet(image, boxes, edit, size);
    const half = size / 2;
    const slots: Slot[] = template.panels.map((panel) => {
        if (
            panel.preview.target === 'atlasLeft' ||
            panel.preview.target === 'atlasRight'
        ) {
            const frameX = panel.preview.target === 'atlasLeft' ? 0 : half;
            const fit = panelFit(panel, frameX, 0, half, size);

            return { panel, href: cropDataUrl(atlas, fit) };
        }

        return {
            panel,
            href: renderPlacedPanel(
                image,
                panel,
                placementOf(design, panel.id),
                900,
            ).toDataURL('image/jpeg', 0.82),
        };
    });
    const frontPanel = panelById(template, 'front');
    const backPanel = panelById(template, 'back');
    const frontFit = frontPanel ? panelFit(frontPanel, 0, 0, half, size) : null;
    const backFit = backPanel ? panelFit(backPanel, half, 0, half, size) : null;

    return {
        painted: await canvasBlob(atlas, 'image/png'),
        svg: svgBlob(
            layoutSvg(
                slots.map((slot) => ({ ...slot, markup: '' })),
                false,
            ),
        ),
        front:
            frontPanel && frontFit
                ? await cutPanelBlob(atlas, frontFit)
                : await canvasBlob(atlas, 'image/png'),
        back:
            backPanel && backFit
                ? await cutPanelBlob(atlas, backFit)
                : await canvasBlob(atlas, 'image/png'),
        panels: slots.map((slot) => ({
            id: slot.panel.id,
            label: slot.panel.label,
            svg: svgBlob(singlePanelSvg(slot)),
        })),
        edit,
        doc: design,
    };
}

/** The strip above each piece that holds its name. Pieces are about 550 mm wide, so the name is large. */
const LABEL_BAND = 48;
const LABEL_SIZE = 24;

function layoutSvg(
    slots: Array<Slot & { markup?: string }>,
    vector: boolean,
): string {
    const margin = 12;
    const gap = 16;
    const label = LABEL_BAND;
    const bodies = slots.filter(
        (slot) => slot.panel.id === 'front' || slot.panel.id === 'back',
    );
    const rest = slots.filter(
        (slot) => slot.panel.id !== 'front' && slot.panel.id !== 'back',
    );
    const placed: Array<Slot & { markup?: string; x: number; y: number }> = [];
    let cursor = margin;
    let rowHeight = 0;

    for (const slot of bodies) {
        placed.push({ ...slot, x: cursor, y: margin + label });
        cursor += slot.panel.widthMm + gap;
        rowHeight = Math.max(rowHeight, slot.panel.heightMm);
    }

    const firstWidth = Math.max(cursor - gap + margin, margin * 2);
    let secondWidth = margin * 2;
    let height = margin + label + rowHeight + margin;

    if (rest.length > 0) {
        cursor = margin;
        const y = margin + label + rowHeight + gap + label;
        let restHeight = 0;

        for (const slot of rest) {
            placed.push({ ...slot, x: cursor, y });
            cursor += slot.panel.widthMm + gap;
            restHeight = Math.max(restHeight, slot.panel.heightMm);
        }

        secondWidth = cursor - gap + margin;
        height = y + restHeight + margin;
    }

    const width = Math.max(firstWidth, secondWidth, 40);
    const body = placed
        .map((slot) => panelSvg(slot, slot.x, slot.y - label, vector))
        .join('\n');

    return rootSvg(width, height, body);
}

function singlePanelSvg(slot: Slot & { markup?: string }): string {
    const label = LABEL_BAND;
    const width = slot.panel.widthMm;
    const height = slot.panel.heightMm + label;

    return rootSvg(
        width,
        height,
        panelSvg({ ...slot, x: 0, y: label }, 0, 0, Boolean(slot.markup)),
    );
}

function rootSvg(width: number, height: number, body: string): string {
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">
  <title>Print layout</title>
  <desc>${escapeXml(PRINT_NOTE)}</desc>
  ${body}
</svg>`;
}

function panelSvg(
    slot: Slot & { markup?: string; x?: number; y?: number },
    x: number,
    y: number,
    vector: boolean,
): string {
    const panel = slot.panel;
    const label = LABEL_BAND;
    const art = vector
        ? slot.markup || ''
        : `<image xlink:href="${slot.href}" x="0" y="0" width="${panel.widthMm}" height="${panel.heightMm}" />`;
    const safe = panel.safeMm;
    const safeWidth = Math.max(0, panel.widthMm - safe * 2);
    const safeHeight = Math.max(0, panel.heightMm - safe * 2);
    // The print runs past the cut line by the bleed and stops there, following the garment's shape.
    const edge =
        bleedPath(panel.outline, panel.bleedMm) ??
        `M 0 0 L ${panel.widthMm} 0 L ${panel.widthMm} ${panel.heightMm} L 0 ${panel.heightMm} Z`;

    return `<svg x="${x}" y="${y}" width="${panel.widthMm}" height="${panel.heightMm + label}" viewBox="0 0 ${panel.widthMm} ${panel.heightMm + label}" overflow="visible">
  <defs><clipPath id="${panel.id}-edge"><path d="${edge}" /></clipPath></defs>
  <text x="0" y="${LABEL_BAND - 18}" font-size="${LABEL_SIZE}" font-family="sans-serif" fill="#111111">${escapeXml(panel.label)}</text>
  <g transform="translate(0 ${label})">
    <g id="${panel.id}-print" clip-path="url(#${panel.id}-edge)">${art}</g>
    <g id="${panel.id}-template"><path d="${edge}" fill="none" stroke="#111111" stroke-width="0.5" /></g>
    <g id="${panel.id}-cut"><path d="${panel.outline}" fill="none" stroke="#ed1c24" stroke-width="0.6" stroke-dasharray="5 3" /></g>
    <g id="${panel.id}-safe"><rect x="${safe}" y="${safe}" width="${safeWidth}" height="${safeHeight}" fill="none" stroke="#1d4ed8" stroke-width="0.3" stroke-dasharray="2 1.2" /></g>
  </g>
</svg>`;
}

function panelMarkup(
    panel: Panel,
    elements: DesignElement[],
    shirtColor: string,
): string {
    const shapes = paintOrder(elements)
        .map((element) =>
            element.type === 'background'
                ? backgroundMarkup(element, panel, shirtColor, panel.id)
                : elementMarkup(legacyToMm(element, panel), panel),
        )
        .join('');

    // The cloth colour runs out into the bleed too, so a piece whose edge touches the sheet still has it.
    const bleed = panel.bleedMm;

    return `<rect x="${-bleed}" y="${-bleed}" width="${panel.widthMm + bleed * 2}" height="${panel.heightMm + bleed * 2}" fill="${escapeXml(shirtColor)}" />${shapes}`;
}

/** Tells the server's .ai export which page of the customer's file to print instead of this picture. */
function originalMarkup(origin?: ArtOrigin): string {
    if (!origin) {
        return '';
    }

    const f = (value: number) => value.toFixed(6);
    const clip = origin.clip.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');

    return ` data-original="${origin.page} ${origin.place.map(f).join(' ')} ${origin.mirror ? 1 : 0}" data-original-clip="${clip}"`;
}

/** Tells the server which lettering is the sample player, so it can print each player on a team list. */
function kitMarkup(element: TextElement, box: Box, panel: Panel): string {
    const line = kitLineOf(element);

    return line
        ? ` data-kit="${line}" data-kit-top="${n(box.y)}" data-kit-room="${n(letterRoom({ ...element, ...box }, panel))}"`
        : '';
}

let shadowCounter = 0;

/** SVG for one millimetre element. It pivots, flips, and wraps exactly like the editor does. */
function elementMarkup(source: DesignElement, panel: Panel): string {
    // A text box is as tall as its wrapped lines, whatever height was saved with it.
    const element =
        source.type === 'text'
            ? { ...source, height: layoutText(source).height }
            : source;
    const box: Box = {
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height,
    };
    const pivot = pivotOf(element, box);
    const parts: string[] = [];

    if (element.rotation) {
        parts.push(
            `rotate(${n(element.rotation)} ${n(pivot.x)} ${n(pivot.y)})`,
        );
    }

    const flipX = element.scaleX || 1;
    const flipY = element.scaleY || 1;

    if (flipX !== 1 || flipY !== 1) {
        parts.push(
            `translate(${n(pivot.x)} ${n(pivot.y)}) scale(${n(flipX)} ${n(flipY)}) translate(${n(-pivot.x)} ${n(-pivot.y)})`,
        );
    }

    const turn = parts.length > 0 ? ` transform="${parts.join(' ')}"` : '';
    const opacity =
        element.opacity < 1 ? ` opacity="${n(element.opacity)}"` : '';

    if (element.type === 'text') {
        return textMarkup(element, box, turn, opacity, panel);
    }

    if (element.type === 'image' && isEmbeddable(element.src)) {
        return `<image xlink:href="${escapeXml(element.src)}" x="${n(box.x)}" y="${n(box.y)}" width="${n(box.width)}" height="${n(box.height)}" preserveAspectRatio="none"${originalMarkup(element.origin)}${turn}${opacity} />`;
    }

    if (element.type === 'shape') {
        return shapeMarkup(element, box, turn, opacity);
    }

    if (element.type === 'line') {
        return lineMarkup(element, box, turn, opacity);
    }

    if (element.type === 'sticker' && element.svg.includes('<svg')) {
        return stickerMarkup(element, box, turn, opacity);
    }

    return '';
}

function stickerMarkup(
    element: StickerElement,
    box: Box,
    turn: string,
    opacity: string,
): string {
    const svg = element.svg.replace(/<\?xml[^>]*>/g, '');

    return `<svg x="${n(box.x)}" y="${n(box.y)}" width="${n(box.width)}" height="${n(box.height)}" preserveAspectRatio="none"${turn}${opacity}>${svg}</svg>`;
}

function lineMarkup(
    element: LineElement,
    box: Box,
    turn: string,
    opacity: string,
): string {
    const source = element.points?.length
        ? element.points
        : [0, 0, box.width, 0];
    const points = source
        .map((value, index) => n((index % 2 === 0 ? box.x : box.y) + value))
        .join(' ');
    const dash = element.dash?.length
        ? ` stroke-dasharray="${element.dash.map(n).join(' ')}"`
        : '';

    return `<polyline points="${points}" fill="none" stroke="${escapeXml(element.stroke)}" stroke-width="${n(element.strokeWidth)}" stroke-linecap="${element.lineCap || 'round'}" stroke-linejoin="${element.lineJoin || 'round'}"${dash}${turn}${opacity} />`;
}

function textMarkup(
    element: TextElement,
    box: Box,
    turn: string,
    opacity: string,
    panel: Panel,
): string {
    const layout = layoutText(element, box.width);
    const anchor =
        element.align === 'left'
            ? 'start'
            : element.align === 'right'
              ? 'end'
              : 'middle';
    const x =
        element.align === 'left'
            ? box.x
            : element.align === 'right'
              ? box.x + box.width
              : box.x + box.width / 2;
    const weight = element.fontWeight === 'bold' ? ` font-weight="700"` : '';
    const style = element.fontStyle === 'italic' ? ` font-style="italic"` : '';
    const decoration =
        element.textDecoration === 'underline'
            ? ` text-decoration="underline"`
            : '';
    const spacing = element.letterSpacing
        ? ` letter-spacing="${n(element.letterSpacing)}"`
        : '';
    const stroke =
        element.stroke && (element.strokeWidth || 0) > 0
            ? ` stroke="${escapeXml(element.stroke)}" stroke-width="${n(element.strokeWidth || 0)}" stroke-linejoin="round" paint-order="stroke fill"`
            : '';
    let filter = '';
    let defs = '';

    if (element.shadowBlur && element.shadowBlur > 0) {
        shadowCounter += 1;
        const id = `shadow-${shadowCounter}`;
        defs = `<defs><filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur in="SourceAlpha" stdDeviation="${n(element.shadowBlur / 2)}" /><feOffset dx="${n(element.shadowOffsetX || 0)}" dy="${n(element.shadowOffsetY || 0)}" result="blur" /><feFlood flood-color="${escapeXml(element.shadowColor || '#000000')}" /><feComposite in2="blur" operator="in" /><feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>`;
        filter = ` filter="url(#${id})"`;
    }

    const lines = layout.lines
        .map((line, index) => {
            const y =
                box.y +
                (index + 0.5) * layout.lineHeight +
                layout.baselineShift;

            return `<tspan x="${n(x)}" y="${n(y)}">${escapeXml(line) || '&#160;'}</tspan>`;
        })
        .join('');

    return `${defs}<text font-size="${n(layout.fontSize)}" font-family="${escapeXml(fontStack(element.fontFamily))}" text-anchor="${anchor}" fill="${escapeXml(element.fill)}"${weight}${style}${decoration}${spacing}${stroke}${filter}${turn}${opacity}${kitMarkup(element, box, panel)} xml:space="preserve">${lines}</text>`;
}

function shapeMarkup(
    element: ShapeElement,
    box: Box,
    turn: string,
    opacity: string,
): string {
    const fill = escapeXml(
        element.fill && element.fill !== 'transparent' ? element.fill : 'none',
    );
    const stroke =
        element.strokeWidth > 0 && element.stroke
            ? ` stroke="${escapeXml(element.stroke)}" stroke-width="${n(element.strokeWidth)}" stroke-linejoin="round"`
            : '';

    if (element.shapeType === 'circle') {
        return `<ellipse cx="${n(box.x + box.width / 2)}" cy="${n(box.y + box.height / 2)}" rx="${n(box.width / 2)}" ry="${n(box.height / 2)}" fill="${fill}"${stroke}${turn}${opacity} />`;
    }

    const polygon = shapePolygon(element.shapeType, box.width, box.height);

    if (polygon) {
        const points = polygon
            .map((value, index) => n((index % 2 === 0 ? box.x : box.y) + value))
            .join(' ');

        return `<polygon points="${points}" fill="${fill}"${stroke}${turn}${opacity} />`;
    }

    const radius = Math.max(
        0,
        Math.min(element.cornerRadius ?? 0, box.width / 2, box.height / 2),
    );
    const round = radius > 0 ? ` rx="${n(radius)}" ry="${n(radius)}"` : '';

    return `<rect x="${n(box.x)}" y="${n(box.y)}" width="${n(box.width)}" height="${n(box.height)}"${round} fill="${fill}"${stroke}${turn}${opacity} />`;
}

function cropDataUrl(source: HTMLCanvasElement, rect: PanelRect): string {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(rect.width));
    canvas.height = Math.max(1, Math.round(rect.height));
    const context = canvas.getContext('2d');

    if (!context) {
        return '';
    }

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
        source,
        rect.x,
        rect.y,
        rect.width,
        rect.height,
        0,
        0,
        canvas.width,
        canvas.height,
    );

    return canvas.toDataURL('image/jpeg', 0.82);
}

async function cutPanelBlob(
    source: HTMLCanvasElement,
    rect: PanelRect,
): Promise<Blob> {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(rect.width));
    canvas.height = Math.max(1, Math.round(rect.height));
    const context = canvas.getContext('2d');

    if (!context) {
        return canvasBlob(canvas, 'image/png');
    }

    context.drawImage(
        source,
        rect.x,
        rect.y,
        rect.width,
        rect.height,
        0,
        0,
        canvas.width,
        canvas.height,
    );

    return canvasBlob(canvas, 'image/png');
}

export function canvasBlob(
    canvas: HTMLCanvasElement,
    type: string,
    quality?: number,
): Promise<Blob> {
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (blob) {
                    resolve(blob);
                } else {
                    reject(new Error('The print file could not be encoded.'));
                }
            },
            type,
            quality,
        );
    });
}

function svgBlob(svg: string): Blob {
    return new Blob([svg], { type: 'image/svg+xml' });
}

const embedded = new Map<string, string>();

async function asData(src: string): Promise<string> {
    if (src.startsWith('data:')) {
        return src;
    }

    const known = embedded.get(src);

    if (known) {
        return known;
    }

    const response = await fetch(src);

    if (!response.ok) {
        throw new Error('A picture could not be read.');
    }

    const blob = await response.blob();
    const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
    embedded.set(src, data);

    return data;
}

/**
 * The print layout has to hold its pictures itself, because the .ai and .svg are opened away from the
 * site. A saved design keeps only each picture's address, so read those back in as data.
 *
 * With `dpi`, a picture that is finer than that at the size it has on the shirt is made smaller.
 */
export async function embedImages(
    elements: DesignElement[],
    dpi = Infinity,
): Promise<DesignElement[]> {
    return Promise.all(
        elements.map(async (element) =>
            element.type === 'image' && element.src
                ? {
                      ...element,
                      src: await printPicture(
                          await asData(element.src),
                          (element.width / 25.4) * dpi,
                      ),
                  }
                : element,
        ),
    );
}

function isEmbeddable(src: string): boolean {
    return (
        src.startsWith('data:image/') ||
        src.startsWith('/') ||
        src.startsWith('http://') ||
        src.startsWith('https://')
    );
}

function escapeXml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function n(value: number): string {
    return Number.isFinite(value) ? value.toFixed(2) : '0';
}
