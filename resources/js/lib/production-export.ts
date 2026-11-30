import { ATLAS_SIZE, type PixelRect } from "@/components/apparel/ShirtModel";
import { panelById, panelFit, type GarmentTemplate, type Panel, type PanelRect } from "@/lib/garment-template";
import { elementOnPanel, placementOf, toSheetEdit, type ProductionDesign } from "@/lib/production-doc";
import { renderSheet } from "@/lib/sheet-paint";
import type { Placement, SheetEdit } from "@/lib/sheet-edit";
import type { DesignElement, ShapeElement, TextElement } from "@/types/designer";

const EXPORT_SIZES = [2048, 1536, 1024];
const MAX_BYTES = 18 * 1024 * 1024;
const ZONE = { x: 110, y: 80, width: 180, height: 220 };

const PRINT_NOTE =
    "Panels are a nominal size M pattern at 100% millimetre scale. Print the whole panel, including the colour outside the black outline: that is the bleed. Cut on the black outline. Red is the outer edge of the sheet. Blue is the safe inset. The back panel is stored as printed; the mockup mirrors it onto the garment. When a vector file was uploaded, that file is the authoritative production art and this layout is the placement reference.";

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
        const largestPanel = last.panels.reduce((sizeOnDisk, panel) => Math.max(sizeOnDisk, panel.svg.size), 0);

        if (last.painted.size <= MAX_BYTES && last.svg.size <= MAX_BYTES && last.front.size <= MAX_BYTES && last.back.size <= MAX_BYTES && largestPanel <= MAX_BYTES) {
            return last;
        }
    }

    if (!last) {
        throw new Error("The print file could not be encoded.");
    }

    return last;
}

export function renderPlacedPanel(
    image: SheetSource,
    panel: Panel,
    placement: Placement,
    outputWidth: number,
): HTMLCanvasElement {
    const outputHeight = Math.max(1, Math.round(outputWidth * (panel.heightMm / panel.widthMm)));
    const canvas = document.createElement("canvas");
    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const context = canvas.getContext("2d");

    if (!context) {
        return canvas;
    }

    const cover = Math.max(outputWidth / Math.max(image.width, 1), outputHeight / Math.max(image.height, 1));
    const drawW = image.width * cover * placement.scale;
    const drawH = image.height * cover * placement.scale;
    const panX = (placement.panX / ATLAS_SIZE) * outputWidth;
    const panY = (placement.panY / ATLAS_SIZE) * outputWidth;

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, outputWidth, outputHeight);
    context.save();
    context.translate(outputWidth / 2 + panX, outputHeight / 2 + panY);
    context.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
    context.restore();

    return canvas;
}

export function averageColor(canvas: HTMLCanvasElement): string {
    const context = canvas.getContext("2d", { willReadFrequently: true });

    if (!context || canvas.width < 1 || canvas.height < 1) {
        return "#ffffff";
    }

    let red = 0;
    let green = 0;
    let blue = 0;
    let count = 0;
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);

    for (let index = 0; index < data.length; index += 4 * 24) {
        const alpha = data[index + 3];

        if (alpha < 16 || (data[index] > 245 && data[index + 1] > 245 && data[index + 2] > 245)) {
            continue;
        }

        red += data[index];
        green += data[index + 1];
        blue += data[index + 2];
        count += 1;
    }

    if (count === 0) {
        return "#ffffff";
    }

    const channel = (value: number) => Math.round(value / count).toString(16).padStart(2, "0");

    return `#${channel(red)}${channel(green)}${channel(blue)}`;
}

export function buildElementLayoutSvg(template: GarmentTemplate, elements: DesignElement[], shirtColor: string): string {
    const slots: Array<Slot & { markup: string }> = template.panels.map((panel) => ({
        panel,
        href: "",
        markup: panelMarkup(panel, elements.filter((element) => element.visible && elementOnPanel(element, panel.id)), shirtColor),
    }));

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
        if (panel.preview.target === "atlasLeft" || panel.preview.target === "atlasRight") {
            const frameX = panel.preview.target === "atlasLeft" ? 0 : half;
            const fit = panelFit(panel, frameX, 0, half, size);

            return { panel, href: cropDataUrl(atlas, fit) };
        }

        return { panel, href: renderPlacedPanel(image, panel, placementOf(design, panel.id), 900).toDataURL("image/jpeg", 0.82) };
    });
    const frontPanel = panelById(template, "front");
    const backPanel = panelById(template, "back");
    const frontFit = frontPanel ? panelFit(frontPanel, 0, 0, half, size) : null;
    const backFit = backPanel ? panelFit(backPanel, half, 0, half, size) : null;

    return {
        painted: await canvasBlob(atlas, "image/png"),
        svg: svgBlob(layoutSvg(slots.map((slot) => ({ ...slot, markup: "" })), false)),
        front: frontPanel && frontFit ? await cutPanelBlob(atlas, frontFit, frontPanel) : await canvasBlob(atlas, "image/png"),
        back: backPanel && backFit ? await cutPanelBlob(atlas, backFit, backPanel) : await canvasBlob(atlas, "image/png"),
        panels: slots.map((slot) => ({
            id: slot.panel.id,
            label: slot.panel.label,
            svg: svgBlob(singlePanelSvg(slot)),
        })),
        edit,
        doc: design,
    };
}

function layoutSvg(slots: Array<Slot & { markup?: string }>, vector: boolean): string {
    const margin = 12;
    const gap = 16;
    const label = 8;
    const bodies = slots.filter((slot) => slot.panel.id === "front" || slot.panel.id === "back");
    const rest = slots.filter((slot) => slot.panel.id !== "front" && slot.panel.id !== "back");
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
    const body = placed.map((slot) => panelSvg(slot, slot.x, slot.y - label, vector)).join("\n");

    return rootSvg(width, height, body);
}

function singlePanelSvg(slot: Slot & { markup?: string }): string {
    const label = 8;
    const width = slot.panel.widthMm;
    const height = slot.panel.heightMm + label;

    return rootSvg(width, height, panelSvg({ ...slot, x: 0, y: label }, 0, 0, Boolean(slot.markup)));
}

function rootSvg(width: number, height: number, body: string): string {
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">
  <title>Print layout</title>
  <desc>${escapeXml(PRINT_NOTE)}</desc>
  ${body}
</svg>`;
}

function panelSvg(slot: Slot & { markup?: string; x?: number; y?: number }, x: number, y: number, vector: boolean): string {
    const panel = slot.panel;
    const label = 8;
    const art = vector
        ? slot.markup || ""
        : `<image href="${slot.href}" xlink:href="${slot.href}" x="0" y="0" width="${panel.widthMm}" height="${panel.heightMm}" />`;
    const safe = panel.safeMm;
    const safeWidth = Math.max(0, panel.widthMm - safe * 2);
    const safeHeight = Math.max(0, panel.heightMm - safe * 2);

    return `<svg x="${x}" y="${y}" width="${panel.widthMm}" height="${panel.heightMm + label}" viewBox="0 0 ${panel.widthMm} ${panel.heightMm + label}">
  <text x="0" y="6" font-size="5" font-family="sans-serif" fill="#111111">${escapeXml(panel.label)}</text>
  <g transform="translate(0 ${label})">
    <g id="${panel.id}-print">${art}</g>
    <g id="${panel.id}-bleed"><rect x="0" y="0" width="${panel.widthMm}" height="${panel.heightMm}" fill="none" stroke="#b91c1c" stroke-width="0.4" /></g>
    <g id="${panel.id}-safe"><rect x="${safe}" y="${safe}" width="${safeWidth}" height="${safeHeight}" fill="none" stroke="#1d4ed8" stroke-width="0.3" stroke-dasharray="2 1.2" /></g>
    <g id="${panel.id}-outline"><path d="${panel.outline}" fill="none" stroke="#111111" stroke-width="0.55" /></g>
  </g>
</svg>`;
}

function panelMarkup(panel: Panel, elements: DesignElement[], shirtColor: string): string {
    const shapes = elements.map((element) => elementMarkup(element, panel)).join("");

    return `<rect x="0" y="0" width="${panel.widthMm}" height="${panel.heightMm}" fill="${escapeXml(shirtColor)}" />${shapes}`;
}

function elementMarkup(element: DesignElement, panel: Panel): string {
    const box = mapBox(element, panel);
    const turn = element.rotation
        ? ` transform="rotate(${element.rotation} ${box.x + box.width / 2} ${box.y + box.height / 2})"`
        : "";
    const opacity = element.opacity < 1 ? ` opacity="${element.opacity}"` : "";

    if (element.type === "text") {
        return textMarkup(element, box, turn, opacity, panel);
    }

    if (element.type === "image" && isEmbeddable(element.src)) {
        return `<image href="${escapeXml(element.src)}" xlink:href="${escapeXml(element.src)}" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}"${turn}${opacity} />`;
    }

    if (element.type === "shape") {
        return shapeMarkup(element, box, turn, opacity);
    }

    if (element.type === "line") {
        const innerW = panel.widthMm - panel.safeMm * 2;
        const innerH = panel.heightMm - panel.safeMm * 2;
        const points = element.points
            .map((value, index) => {
                const mapped = index % 2 === 0
                    ? box.x + (value / ZONE.width) * innerW
                    : box.y + (value / ZONE.height) * innerH;

                return n(mapped);
            })
            .join(" ");

        return `<polyline points="${points}" fill="none" stroke="${escapeXml(element.stroke)}" stroke-width="${n((element.strokeWidth / ZONE.height) * innerH)}"${turn}${opacity} />`;
    }

    if (element.type === "sticker" && element.svg.includes("<svg")) {
        const svg = element.svg.replace(/<\?xml[^>]*>/g, "");

        return `<svg x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}"${turn}${opacity}>${svg}</svg>`;
    }

    return "";
}

function textMarkup(
    element: TextElement,
    box: { x: number; y: number; width: number; height: number },
    turn: string,
    opacity: string,
    panel: Panel,
): string {
    const innerH = panel.heightMm - panel.safeMm * 2;
    const fontSize = Math.max(1, (element.fontSize / ZONE.height) * innerH);
    const anchor = element.align === "left" ? "start" : element.align === "right" ? "end" : "middle";
    const x = element.align === "left" ? box.x : element.align === "right" ? box.x + box.width : box.x + box.width / 2;
    const text = element.textTransform === "uppercase"
        ? element.text.toUpperCase()
        : element.textTransform === "lowercase"
            ? element.text.toLowerCase()
            : element.text;
    const weight = element.fontWeight === "bold" ? ` font-weight="700"` : "";
    const style = element.fontStyle === "italic" ? ` font-style="italic"` : "";

    return `<text x="${n(x)}" y="${n(box.y + fontSize)}" font-size="${n(fontSize)}" font-family="sans-serif" text-anchor="${anchor}" fill="${escapeXml(element.fill)}"${weight}${style}${turn}${opacity}>${escapeXml(text)}</text>`;
}

function shapeMarkup(element: ShapeElement, box: { x: number; y: number; width: number; height: number }, turn: string, opacity: string): string {
    const fill = escapeXml(element.fill || "none");
    const stroke = element.strokeWidth > 0 ? ` stroke="${escapeXml(element.stroke)}" stroke-width="${element.strokeWidth}"` : "";

    if (element.shapeType === "circle") {
        return `<ellipse cx="${n(box.x + box.width / 2)}" cy="${n(box.y + box.height / 2)}" rx="${n(box.width / 2)}" ry="${n(box.height / 2)}" fill="${fill}"${stroke}${turn}${opacity} />`;
    }

    if (element.shapeType === "triangle") {
        const points = `${n(box.x + box.width / 2)},${n(box.y)} ${n(box.x + box.width)},${n(box.y + box.height)} ${n(box.x)},${n(box.y + box.height)}`;

        return `<polygon points="${points}" fill="${fill}"${stroke}${turn}${opacity} />`;
    }

    if (element.shapeType === "diamond") {
        const points = `${n(box.x + box.width / 2)},${n(box.y)} ${n(box.x + box.width)},${n(box.y + box.height / 2)} ${n(box.x + box.width / 2)},${n(box.y + box.height)} ${n(box.x)},${n(box.y + box.height / 2)}`;

        return `<polygon points="${points}" fill="${fill}"${stroke}${turn}${opacity} />`;
    }

    return `<rect x="${n(box.x)}" y="${n(box.y)}" width="${n(box.width)}" height="${n(box.height)}" fill="${fill}"${stroke}${turn}${opacity} />`;
}

function mapBox(element: DesignElement, panel: Panel): { x: number; y: number; width: number; height: number } {
    const innerW = panel.widthMm - panel.safeMm * 2;
    const innerH = panel.heightMm - panel.safeMm * 2;

    return {
        x: panel.safeMm + ((element.x - ZONE.x) / ZONE.width) * innerW,
        y: panel.safeMm + ((element.y - ZONE.y) / ZONE.height) * innerH,
        width: (element.width / ZONE.width) * innerW,
        height: (element.height / ZONE.height) * innerH,
    };
}

function cropDataUrl(source: HTMLCanvasElement, rect: PanelRect): string {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(rect.width));
    canvas.height = Math.max(1, Math.round(rect.height));
    const context = canvas.getContext("2d");

    if (!context) {
        return "";
    }

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL("image/jpeg", 0.82);
}

async function cutPanelBlob(source: HTMLCanvasElement, rect: PanelRect, _panel: Panel): Promise<Blob> {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(rect.width));
    canvas.height = Math.max(1, Math.round(rect.height));
    const context = canvas.getContext("2d");

    if (!context) {
        return canvasBlob(canvas, "image/png");
    }

    context.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);

    return canvasBlob(canvas, "image/png");
}

export function canvasBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (blob) {
                    resolve(blob);
                } else {
                    reject(new Error("The print file could not be encoded."));
                }
            },
            type,
            quality,
        );
    });
}

function svgBlob(svg: string): Blob {
    return new Blob([svg], { type: "image/svg+xml" });
}

function isEmbeddable(src: string): boolean {
    return src.startsWith("data:image/") || src.startsWith("/") || src.startsWith("http://") || src.startsWith("https://");
}

function escapeXml(value: string): string {
    return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function n(value: number): string {
    return Number.isFinite(value) ? value.toFixed(2) : "0";
}
