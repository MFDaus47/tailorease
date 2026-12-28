import type { PanelArt } from '@/lib/designer-upload';
import { panelById } from '@/lib/garment-template';
import type { GarmentTemplate, Panel } from '@/lib/garment-template';
import { maskOutline, shrinkMask } from '@/lib/mask-outline';
import { flattenPath, polygonBounds } from '@/lib/outline-geometry';
import type { ArtOrigin } from '@/types/designer';

export type PieceRect = {
    x: number;
    y: number;
    width: number;
    height: number;
    area: number;
};

type SheetPiece = PieceRect & { source: number; rise: number; traced: boolean };

export type PrintPieces = {
    front: SheetPiece;
    back: SheetPiece;
    sleeveLeft: SheetPiece | null;
    sleeveRight: SheetPiece | null;
};

const SAMPLE = 180;

const sleeveAspects = new Map<string, number>();

/** Width over height of the sleeve pieces inside the cut line, for an atlas made by `composeSheetPreview`. */
export function sleeveAspect(atlas: string | null): number {
    return (atlas && sleeveAspects.get(atlas)) || 2;
}

/** Records the sleeve width-to-height for an atlas built outside `composeSheetPreview`. */
export function rememberSleeveAspect(atlas: string, aspect: number): void {
    if (atlas && aspect > 0) {
        sleeveAspects.set(atlas, aspect);
    }
}

const patternedSleeves = new Set<string>();

/** Whether an atlas has a pattern printed across its sleeves, so the 3D arm should be covered all the way round. */
export function hasPatternedSleeves(atlas: string | null): boolean {
    return atlas !== null && patternedSleeves.has(atlas);
}

export function rememberPatternedSleeves(atlas: string): void {
    patternedSleeves.add(atlas);
}

/**
 * A sublimation file is separate pieces, sometimes on later pages. Tall panels are the
 * body. A sleeve is recognised by the domed shoulder cap inside its cut line, whichever
 * page that piece is on.
 */
export async function composeSheetPreview(
    url: string | string[],
    onProgress?: (done: number, total: number) => void,
    template: GarmentTemplate | null = null,
): Promise<string | null> {
    const found = await findPieces(url, onProgress);

    return found ? drawAtlas(found.images, found.pieces, template) : null;
}

/**
 * The same pieces, each as its own picture of a pattern panel, for the designer to lay on that panel.
 * Null when the file is not a sheet of garment pieces, for example a single logo.
 */
export async function splitSheet(
    url: string | string[],
    template: GarmentTemplate,
): Promise<PanelArt[] | null> {
    const found = await findPieces(url);

    if (!found) {
        return null;
    }

    const { images, pieces } = found;
    const placed: [Panel['id'], SheetPiece | null, boolean][] = [
        ['front', pieces.front, false],
        ['back', pieces.back, false],
        ['sleeve_left', pieces.sleeveLeft, false],
        [
            'sleeve_right',
            pieces.sleeveRight,
            pieces.sleeveRight === pieces.sleeveLeft,
        ],
    ];

    return placed.flatMap(([id, piece, mirror]) => {
        const panel = panelById(template, id);
        const art =
            panel && piece
                ? drawPanelArt(images[piece.source], piece, panel, mirror)
                : null;

        return art ? [{ panel: id, ...art }] : [];
    });
}

async function findPieces(
    url: string | string[],
    onProgress?: (done: number, total: number) => void,
): Promise<{ images: HTMLImageElement[]; pieces: PrintPieces } | null> {
    const urls = (Array.isArray(url) ? url : [url]).filter(
        (item) => item.length > 0,
    );

    if (urls.length === 0) {
        return null;
    }

    const images: HTMLImageElement[] = [];
    const located: SheetPiece[] = [];

    for (let index = 0; index < urls.length; index += 1) {
        onProgress?.(index, urls.length);
        const image = await loadImage(urls[index]);
        images.push(image);
        located.push(
            ...listPieces(image).map((piece) => ({ ...piece, source: index })),
        );
    }

    onProgress?.(urls.length, urls.length);
    const pieces = choosePieces(images, located);

    return pieces ? { images, pieces } : null;
}

function listPieces(
    image: HTMLImageElement,
): Array<PieceRect & { rise: number; traced: boolean }> {
    const scale = Math.min(1, SAMPLE / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (!context) {
        return [];
    }

    context.drawImage(image, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height).data;
    const background = cornerColor(pixels, width, height);
    const mask = new Uint8Array(width * height);

    for (let index = 0; index < mask.length; index += 1) {
        const offset = index * 4;
        mask[index] = isBackground(
            pixels[offset],
            pixels[offset + 1],
            pixels[offset + 2],
            background,
        )
            ? 0
            : 1;
    }

    const boxes = separateStackedPieces(
        components(mask, width, height),
        mask,
        width,
    );
    const scaleX = image.width / width;
    const scaleY = image.height / height;
    const pieces = boxes
        .map((box) => {
            const x0 = Math.max(0, (box.minX - 1) * scaleX);
            const y0 = Math.max(0, (box.minY - 1) * scaleY);
            const x1 = Math.min(image.width, (box.maxX + 2) * scaleX);
            const y1 = Math.min(image.height, (box.maxY + 2) * scaleY);

            return {
                x: x0,
                y: y0,
                width: x1 - x0,
                height: y1 - y0,
                area: box.area * scaleX * scaleY,
            };
        })
        .filter(
            (box) =>
                box.width > image.width * 0.04 &&
                box.height > image.height * 0.03,
        );

    const largest = pieces.reduce((max, box) => Math.max(max, box.area), 0);

    return pieces.map((box) => {
        const shape =
            box.area > largest * 0.05
                ? sleeveShape(image, box)
                : { rise: 0, traced: false };

        return { ...box, rise: shape.rise, traced: shape.traced };
    });
}

function choosePieces(
    images: HTMLImageElement[],
    pieces: SheetPiece[],
): PrintPieces | null {
    if (pieces.length === 0) {
        return null;
    }

    const traced = pieces.filter((box) => box.traced);
    const sleeves = pieces
        .filter(
            (box) =>
                box.rise >= 0.07 &&
                box.area > Math.max(...pieces.map((item) => item.area)) * 0.08,
        )
        .sort((left, right) => right.area - left.area)
        .slice(0, 2)
        .sort((left, right) => left.source - right.source || left.x - right.x);
    const sleeveSet = new Set(sleeves);
    const tracedBodyPages = new Set(
        traced
            .filter((box) => box.rise < 0.07 && box.height >= box.width * 0.75)
            .map((box) => box.source),
    );
    const bodyPool =
        traced.length > 0
            ? pieces.filter(
                  (box) => box.traced || tracedBodyPages.has(box.source),
              )
            : pieces.filter((box) => box.source === 0);
    const largestBody = bodyPool.reduce(
        (max, box) => Math.max(max, box.area),
        0,
    );
    const bodies = bodyPool
        .filter(
            (box) =>
                !sleeveSet.has(box) &&
                box.height >= box.width * 0.75 &&
                box.area > largestBody * 0.45 &&
                box.rise < 0.07,
        )
        .sort((left, right) => right.area - left.area)
        .slice(0, 2);

    if (bodies.length === 0 || (bodies.length < 2 && sleeves.length === 0)) {
        return null;
    }

    const { front, back } = orderBodies(
        images,
        bodies
            .slice()
            .sort(
                (left, right) => left.source - right.source || left.x - right.x,
            ),
    );

    return {
        front,
        back,
        sleeveLeft: sleeves[0] ?? null,
        sleeveRight: sleeves[1] ?? sleeves[0] ?? null,
    };
}

/**
 * A sleeve cap rises in the middle. A body neck dips, and a media box is flat,
 * so neither of those clears this score.
 */
function sleeveShape(
    image: HTMLImageElement,
    piece: PieceRect,
): { rise: number; traced: boolean } {
    const sample = 320;
    const scale = Math.min(1, sample / Math.max(piece.width, piece.height));
    const width = Math.max(8, Math.round(piece.width * scale));
    const height = Math.max(8, Math.round(piece.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (!context) {
        return { rise: 0, traced: false };
    }

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(
        image,
        piece.x,
        piece.y,
        piece.width,
        piece.height,
        0,
        0,
        width,
        height,
    );
    const pixels = context.getImageData(0, 0, width, height).data;
    const traced = traceSolidCut(pixels, width, height);

    return {
        rise: contourRise(
            traced ?? clothMask(pixels, width, height),
            width,
            height,
        ),
        traced: traced !== null,
    };
}

function clothMask(
    pixels: Uint8ClampedArray,
    width: number,
    height: number,
): Uint8Array {
    const mask = new Uint8Array(width * height);

    for (let index = 0; index < mask.length; index += 1) {
        const offset = index * 4;
        mask[index] = isPaper(
            pixels[offset],
            pixels[offset + 1],
            pixels[offset + 2],
        )
            ? 0
            : 1;
    }

    return mask;
}

function contourRise(mask: Uint8Array, width: number, height: number): number {
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            if (!mask[y * width + x]) {
                continue;
            }

            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
        }
    }

    if (maxX < minX || maxY <= minY) {
        return 0;
    }

    const boxWidth = maxX - minX + 1;
    const boxHeight = maxY - minY + 1;
    const tops = new Array<number>(boxWidth).fill(boxHeight);

    for (let x = minX; x <= maxX; x += 1) {
        for (let y = minY; y <= maxY; y += 1) {
            if (mask[y * width + x]) {
                tops[x - minX] = y - minY;
                break;
            }
        }
    }

    const average = (from: number, to: number) => {
        const start = Math.max(0, Math.floor(boxWidth * from));
        const end = Math.max(start + 1, Math.floor(boxWidth * to));
        let sum = 0;
        let count = 0;

        for (
            let index = start;
            index < end && index < tops.length;
            index += 1
        ) {
            sum += tops[index];
            count += 1;
        }

        return count > 0 ? sum / count : boxHeight;
    };

    const middle = average(0.4, 0.6);
    const sides = (average(0.08, 0.22) + average(0.78, 0.92)) / 2;

    return (sides - middle) / boxHeight;
}

function drawAtlas(
    images: HTMLImageElement[],
    pieces: PrintPieces,
    template: GarmentTemplate | null,
): string {
    const panel = (id: Panel['id']) =>
        template ? panelById(template, id) : null;
    const size = 2048;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');

    if (!context) {
        return '';
    }

    const half = size / 2;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);
    drawWearable(
        context,
        images[pieces.front.source],
        pieces.front,
        0,
        0,
        half,
        half,
        false,
        false,
        panel('front'),
    );
    drawWearable(
        context,
        images[pieces.back.source],
        pieces.back,
        half,
        0,
        half,
        half,
        false,
        false,
        panel('back'),
    );

    const aspects: number[] = [];

    if (pieces.sleeveLeft) {
        aspects.push(
            drawWearable(
                context,
                images[pieces.sleeveLeft.source],
                pieces.sleeveLeft,
                0,
                half,
                half,
                half,
                false,
                true,
                panel('sleeve_left'),
            ),
        );
    }

    if (pieces.sleeveRight) {
        aspects.push(
            drawWearable(
                context,
                images[pieces.sleeveRight.source],
                pieces.sleeveRight,
                half,
                half,
                half,
                half,
                pieces.sleeveRight === pieces.sleeveLeft,
                true,
                panel('sleeve_right'),
            ),
        );
    }

    const atlas = canvas.toDataURL('image/png');

    if (aspects.length > 0) {
        sleeveAspects.set(
            atlas,
            aspects.reduce((sum, value) => sum + value, 0) / aspects.length,
        );
    }

    return atlas;
}

/**
 * The piece with the deeper neck opening is the collared one, so it is the front.
 * A flat top is the back. Left-to-right is only the fallback when neither neck dips.
 */
function orderBodies(
    images: HTMLImageElement[],
    bodies: SheetPiece[],
): { front: SheetPiece; back: SheetPiece } {
    const left = bodies[0];
    const right = bodies[1] ?? bodies[0];

    if (bodies.length < 2) {
        return { front: left, back: right };
    }

    const leftDip = neckDip(images[left.source], left);
    const rightDip = neckDip(images[right.source], right);

    if (Math.abs(leftDip - rightDip) < 0.035) {
        return { front: left, back: right };
    }

    return leftDip > rightDip
        ? { front: left, back: right }
        : { front: right, back: left };
}

function neckDip(image: HTMLImageElement, piece: PieceRect): number {
    const sample = 160;
    const scale = Math.min(1, sample / Math.max(piece.width, piece.height));
    const width = Math.max(8, Math.round(piece.width * scale));
    const height = Math.max(8, Math.round(piece.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (!context) {
        return 0;
    }

    context.drawImage(
        image,
        piece.x,
        piece.y,
        piece.width,
        piece.height,
        0,
        0,
        width,
        height,
    );
    const pixels = context.getImageData(0, 0, width, height).data;
    const topOf = (start: number, end: number) => {
        for (let y = 0; y < height; y += 1) {
            for (let x = start; x < end; x += 1) {
                const offset = (y * width + x) * 4;

                if (
                    !isPaper(
                        pixels[offset],
                        pixels[offset + 1],
                        pixels[offset + 2],
                    )
                ) {
                    return y / height;
                }
            }
        }

        return 0;
    };
    const shoulder = Math.min(
        topOf(0, Math.round(width * 0.22)),
        topOf(Math.round(width * 0.78), width),
    );
    const neck = topOf(Math.round(width * 0.38), Math.round(width * 0.62));

    return neck - shoulder;
}

/**
 * Page white and the colour outside the cut line are bleed. The mockup keeps only the
 * artwork inside the line. A solid line of any colour is traced, including where it
 * curves in at the neck, armhole, and hem. A dashed line falls back to the ring just
 * inside the outer edge. What lies outside the line, including the line itself, is
 * replaced by the cloth next to it.
 */
function cutPiece(image: HTMLImageElement, piece: PieceRect) {
    const scale = 960 / Math.max(piece.width, piece.height);
    const workWidth = Math.max(8, Math.round(piece.width * scale));
    const workHeight = Math.max(8, Math.round(piece.height * scale));
    const work = document.createElement('canvas');
    work.width = workWidth;
    work.height = workHeight;
    const workContext = work.getContext('2d', { willReadFrequently: true });

    if (!workContext) {
        return null;
    }

    workContext.fillStyle = '#ffffff';
    workContext.fillRect(0, 0, workWidth, workHeight);
    workContext.imageSmoothingQuality = 'high';
    workContext.drawImage(
        image,
        piece.x,
        piece.y,
        piece.width,
        piece.height,
        0,
        0,
        workWidth,
        workHeight,
    );
    const frame = workContext.getImageData(0, 0, workWidth, workHeight);
    const keep = insideCut(frame.data, workWidth, workHeight);
    extendFromCut(frame.data, keep, workWidth, workHeight);

    workContext.putImageData(frame, 0, 0);
    const cut = keptBox(keep, workWidth, workHeight);

    return { work, keep, cut, scale };
}

/** The longest side of a panel picture. Uploaded pages are drawn at 72 DPI, so few pieces reach it. */
const PANEL_ART_MAX = 2400;

/** The rectangle a piece is drawn on, in millimetres, and where the cut line's box lies in it. */
type Frame = {
    widthMm: number;
    heightMm: number;
    bounds: { x: number; y: number; width: number; height: number };
};

function panelFrame(panel: Panel, margin = 0): Frame | null {
    const bounds = polygonBounds(flattenPath(panel.outline));

    return bounds && bounds.width > 0 && bounds.height > 0
        ? {
              widthMm: panel.widthMm + margin * 2,
              heightMm: panel.heightMm + margin * 2,
              bounds: {
                  x: bounds.x + margin,
                  y: bounds.y + margin,
                  width: bounds.width,
                  height: bounds.height,
              },
          }
        : null;
}

/**
 * One piece as a picture of its whole pattern panel and the bleed around it, at the detail the page was
 * drawn with. The cut is found on a small copy; inside it the pixels come straight from the page, and
 * outside it the cloth colour carries on. JPEG keeps the four pieces small enough for the saved print layout.
 */
function drawPanelArt(
    image: HTMLImageElement,
    piece: SheetPiece,
    panel: Panel,
    mirror: boolean,
): { src: string; origin?: ArtOrigin } | null {
    const frame = panelFrame(panel, panel.bleedMm);
    const cutout = cutPiece(image, piece);

    if (!frame || !cutout) {
        return null;
    }

    const { work, keep, cut, scale } = cutout;
    const { bounds } = frame;
    const longSide = Math.max(frame.widthMm, frame.heightMm);
    const density = Math.min(
        cut.width / scale / bounds.width,
        PANEL_ART_MAX / longSide,
    );
    const width = Math.max(1, Math.round(frame.widthMm * density));
    const height = Math.max(1, Math.round(frame.heightMm * density));
    const baseScale = Math.min(1, 1024 / Math.max(width, height));
    const base = placeInPanel(
        work,
        cut,
        frame,
        Math.max(1, width * baseScale),
        Math.max(1, height * baseScale),
    );
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    const sharp = document.createElement('canvas');
    sharp.width = width;
    sharp.height = height;
    const sharpContext = sharp.getContext('2d');
    const mask = document.createElement('canvas');
    mask.width = work.width;
    mask.height = work.height;
    const maskContext = mask.getContext('2d');

    if (!base || !context || !sharpContext || !maskContext) {
        return null;
    }

    const alpha = maskContext.createImageData(mask.width, mask.height);

    for (let index = 0; index < keep.length; index += 1) {
        alpha.data[index * 4 + 3] = keep[index] ? 255 : 0;
    }

    maskContext.putImageData(alpha, 0, 0);

    const target = [
        bounds.x * density,
        bounds.y * density,
        bounds.width * density,
        bounds.height * density,
    ] as const;
    sharpContext.imageSmoothingQuality = 'high';
    sharpContext.drawImage(
        mask,
        cut.x,
        cut.y,
        cut.width,
        cut.height,
        ...target,
    );
    sharpContext.globalCompositeOperation = 'source-in';
    sharpContext.drawImage(
        image,
        piece.x + cut.x / scale,
        piece.y + cut.y / scale,
        cut.width / scale,
        cut.height / scale,
        ...target,
    );

    if (mirror) {
        context.translate(width, 0);
        context.scale(-1, 1);
    }

    context.imageSmoothingQuality = 'high';
    context.drawImage(base, 0, 0, width, height);
    context.drawImage(sharp, 0, 0);

    return {
        src: canvas.toDataURL('image/jpeg', 0.92),
        origin: originOf(image, piece, cutout, frame, mirror),
    };
}

/** How the page lies on a panel picture, and the cut line as a shape, both as fractions of the picture. */
function originOf(
    image: HTMLImageElement,
    piece: SheetPiece,
    { work, keep, cut, scale }: NonNullable<ReturnType<typeof cutPiece>>,
    { bounds, widthMm, heightMm }: Frame,
    mirror: boolean,
): ArtOrigin | undefined {
    // One pixel further in, so the file's own cut line is never inside the shape, even where the small copy blurred it.
    const inside = shrinkMask(keep, work.width, work.height);
    const outline = maskOutline(inside, work.width, work.height);

    if (outline.length === 0) {
        return undefined;
    }

    // Fractions of the picture covered by one pixel of the small copy the cut was found on.
    const stepX = bounds.width / widthMm / cut.width;
    const stepY = bounds.height / heightMm / cut.height;
    const x = (at: number) => bounds.x / widthMm + (at - cut.x) * stepX;
    const y = (at: number) => bounds.y / heightMm + (at - cut.y) * stepY;

    return {
        page: piece.source,
        place: [
            x(-piece.x * scale),
            y(-piece.y * scale),
            image.naturalWidth * scale * stepX,
            image.naturalHeight * scale * stepY,
        ],
        mirror,
        clip: outline.map(([col, row]) => [x(col + 0.5), y(row + 0.5)]),
    };
}

function drawWearable(
    context: CanvasRenderingContext2D,
    image: HTMLImageElement,
    piece: PieceRect,
    x: number,
    y: number,
    width: number,
    height: number,
    mirror: boolean,
    sleeve = false,
    panel: Panel | null = null,
): number {
    const cutout = cutPiece(image, piece);

    if (!cutout) {
        return 1;
    }

    const { work, cut } = cutout;
    const frame = panel ? panelFrame(panel) : null;
    const placed = frame ? placeInPanel(work, cut, frame, width, height) : null;

    if (placed) {
        context.save();
        context.imageSmoothingQuality = 'high';

        if (mirror) {
            context.translate(x + width, y);
            context.scale(-1, 1);
            context.drawImage(placed, 0, 0, width, height);
        } else {
            context.drawImage(placed, x, y, width, height);
        }

        context.restore();

        return panel!.widthMm / Math.max(panel!.heightMm, 1);
    }

    const crop = sleeve
        ? cut
        : { x: 0, y: 0, width: work.width, height: work.height };
    context.save();
    context.beginPath();
    context.rect(x, y, width, height);
    context.clip();
    context.imageSmoothingQuality = 'high';

    if (mirror) {
        context.translate(x + width, y);
        context.scale(-1, 1);
        context.drawImage(
            work,
            crop.x,
            crop.y,
            crop.width,
            crop.height,
            0,
            0,
            width,
            height,
        );
    } else {
        context.drawImage(
            work,
            crop.x,
            crop.y,
            crop.width,
            crop.height,
            x,
            y,
            width,
            height,
        );
    }

    context.restore();

    return crop.width / Math.max(1, crop.height);
}

/**
 * Lays a piece into its tile the way the designer lays a panel: the tile is the pattern's whole
 * millimetre box, and the part inside the cut line goes where the template's outline sits in it.
 * That keeps the neck, shoulders and hem where the 3D shirt expects them, whatever page margin or
 * bleed the uploaded file had. The colour beside the piece carries on into the rest of the tile.
 * Returns null when the template outline cannot be read, so the piece is stretched as before.
 */
function placeInPanel(
    work: HTMLCanvasElement,
    cut: { x: number; y: number; width: number; height: number },
    { bounds, widthMm, heightMm }: Frame,
    width: number,
    height: number,
): HTMLCanvasElement | null {
    const tile = document.createElement('canvas');
    tile.width = Math.round(width);
    tile.height = Math.round(height);
    const context = tile.getContext('2d', { willReadFrequently: true });

    if (!context) {
        return null;
    }

    const left = Math.round((bounds.x / widthMm) * tile.width);
    const top = Math.round((bounds.y / heightMm) * tile.height);
    const boxWidth = Math.max(
        1,
        Math.round((bounds.width / widthMm) * tile.width),
    );
    const boxHeight = Math.max(
        1,
        Math.round((bounds.height / heightMm) * tile.height),
    );
    context.imageSmoothingQuality = 'high';
    context.drawImage(
        work,
        cut.x,
        cut.y,
        cut.width,
        cut.height,
        left,
        top,
        boxWidth,
        boxHeight,
    );

    const frame = context.getImageData(0, 0, tile.width, tile.height);
    const drawn = new Uint8Array(tile.width * tile.height);

    for (
        let row = top;
        row < Math.min(tile.height, top + boxHeight);
        row += 1
    ) {
        drawn.fill(
            1,
            row * tile.width + left,
            row * tile.width + Math.min(tile.width, left + boxWidth),
        );
    }

    extendFromCut(frame.data, drawn, tile.width, tile.height);
    context.putImageData(frame, 0, 0);

    return tile;
}

/** The box around everything inside the cut line. A sleeve is stretched to fill its tile from this box. */
function keptBox(keep: Uint8Array, width: number, height: number) {
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    for (let row = 0; row < height; row += 1) {
        for (let col = 0; col < width; col += 1) {
            if (keep[row * width + col]) {
                minX = Math.min(minX, col);
                maxX = Math.max(maxX, col);
                minY = Math.min(minY, row);
                maxY = Math.max(maxY, row);
            }
        }
    }

    if (maxX < minX || maxY < minY) {
        return { x: 0, y: 0, width, height };
    }

    return {
        x: minX,
        y: minY,
        width: maxX - minX + 1,
        height: maxY - minY + 1,
    };
}

/** Every pixel outside the cut takes the colour of the nearest pixel inside it. */
function extendFromCut(
    pixels: Uint8ClampedArray,
    keep: Uint8Array,
    width: number,
    height: number,
) {
    const source = new Int32Array(keep.length).fill(-1);
    let any = false;

    for (let index = 0; index < keep.length; index += 1) {
        if (keep[index]) {
            source[index] = index;
            any = true;
        }
    }

    if (!any) {
        return;
    }

    const gap = (index: number, from: number) => {
        const dx = (index % width) - (from % width);
        const dy = Math.floor(index / width) - Math.floor(from / width);

        return dx * dx + dy * dy;
    };

    const take = (index: number, neighbor: number) => {
        const from = source[neighbor];

        if (from < 0) {
            return;
        }

        if (source[index] < 0 || gap(index, from) < gap(index, source[index])) {
            source[index] = from;
        }
    };

    for (let pass = 0; pass < 2; pass += 1) {
        for (let row = 0; row < height; row += 1) {
            for (let col = 0; col < width; col += 1) {
                const index = row * width + col;

                if (col > 0) {
                    take(index, index - 1);
                }

                if (row > 0) {
                    take(index, index - width);
                }

                if (row > 0 && col > 0) {
                    take(index, index - width - 1);
                }

                if (row > 0 && col + 1 < width) {
                    take(index, index - width + 1);
                }
            }
        }

        for (let row = height - 1; row >= 0; row -= 1) {
            for (let col = width - 1; col >= 0; col -= 1) {
                const index = row * width + col;

                if (col + 1 < width) {
                    take(index, index + 1);
                }

                if (row + 1 < height) {
                    take(index, index + width);
                }

                if (row + 1 < height && col + 1 < width) {
                    take(index, index + width + 1);
                }

                if (row + 1 < height && col > 0) {
                    take(index, index + width - 1);
                }
            }
        }
    }

    for (let index = 0; index < keep.length; index += 1) {
        if (keep[index] || source[index] < 0) {
            continue;
        }

        const from = source[index] * 4;
        const target = index * 4;
        pixels[target] = pixels[from];
        pixels[target + 1] = pixels[from + 1];
        pixels[target + 2] = pixels[from + 2];
        pixels[target + 3] = 255;
    }
}

function insideCut(
    pixels: Uint8ClampedArray,
    width: number,
    height: number,
): Uint8Array {
    return (
        traceSolidCut(pixels, width, height) ??
        insetFromEdge(pixels, width, height)
    );
}

/** A dashed cut stays near the silhouette, so the strong ring there is the line. */
function insetFromEdge(
    pixels: Uint8ClampedArray,
    width: number,
    height: number,
): Uint8Array {
    const mask = new Uint8Array(width * height);

    for (let index = 0; index < mask.length; index += 1) {
        const offset = index * 4;
        mask[index] = isPaper(
            pixels[offset],
            pixels[offset + 1],
            pixels[offset + 2],
        )
            ? 0
            : 1;
    }

    fillInteriorHoles(mask, width, height);
    const distance = distanceToOutside(mask, width, height);
    const cut = cutLineDistance(pixels, distance, width, height);
    const keep = new Uint8Array(mask.length);

    for (let index = 0; index < keep.length; index += 1) {
        keep[index] = distance[index] > cut + 22 ? 1 : 0;
    }

    return keep;
}

/**
 * A solid cut line has cloth on both sides and is only a few pixels thick.
 * The area it closes off is the print. The line and the bleed outside it are not.
 */
function traceSolidCut(
    pixels: Uint8ClampedArray,
    width: number,
    height: number,
): Uint8Array | null {
    const count = width * height;
    const paper = new Uint8Array(count);

    for (let index = 0; index < count; index += 1) {
        const offset = index * 4;
        paper[index] = isPaper(
            pixels[offset],
            pixels[offset + 1],
            pixels[offset + 2],
        )
            ? 1
            : 0;
    }

    const stroke = new Uint8Array(count);
    markThinRuns(pixels, paper, stroke, width, height, true);
    markThinRuns(pixels, paper, stroke, width, height, false);
    const barrier = dilateStroke(stroke, width, height, 2);
    const outside = floodOutside(barrier, width, height);
    const cut = cutWall(barrier, outside, width, height);
    const keep = new Uint8Array(count);
    let kept = 0;
    let cloth = 0;

    for (let index = 0; index < count; index += 1) {
        if (!paper[index]) {
            cloth += 1;
        }

        // Interior strokes, such as a chest logo, are not the cut line.
        if (!outside[index] && !cut[index]) {
            keep[index] = 1;
            kept += 1;
        }
    }

    if (cloth < 100 || kept < cloth * 0.35) {
        return null;
    }

    return keep;
}

function markThinRuns(
    pixels: Uint8ClampedArray,
    paper: Uint8Array,
    stroke: Uint8Array,
    width: number,
    height: number,
    horizontal: boolean,
) {
    const length = horizontal ? width : height;
    const lines = horizontal ? height : width;

    for (let line = 0; line < lines; line += 1) {
        let cursor = 0;

        while (cursor < length) {
            const start = horizontal
                ? line * width + cursor
                : cursor * width + line;

            if (paper[start]) {
                cursor += 1;
                continue;
            }

            let end = cursor + 1;

            while (end < length) {
                const next = horizontal
                    ? line * width + end
                    : end * width + line;

                if (
                    paper[next] ||
                    channelGap(pixels, start * 4, next * 4) >= 70
                ) {
                    break;
                }

                end += 1;
            }

            const run = end - cursor;
            const before = cursor - 1;
            const after = end;

            if (run >= 1 && run <= 6 && before >= 0 && after < length) {
                const beforeIndex = horizontal
                    ? line * width + before
                    : before * width + line;
                const afterIndex = horizontal
                    ? line * width + after
                    : after * width + line;

                if (!paper[beforeIndex] && !paper[afterIndex]) {
                    const gapBefore = channelGap(
                        pixels,
                        start * 4,
                        beforeIndex * 4,
                    );
                    const gapAfter = channelGap(
                        pixels,
                        start * 4,
                        afterIndex * 4,
                    );

                    if (gapBefore > 70 && gapAfter > 70) {
                        for (let step = cursor; step < end; step += 1) {
                            stroke[
                                horizontal
                                    ? line * width + step
                                    : step * width + line
                            ] = 1;
                        }
                    }
                }
            }

            cursor = Math.max(end, cursor + 1);
        }
    }
}

function channelGap(
    pixels: Uint8ClampedArray,
    left: number,
    right: number,
): number {
    return (
        Math.abs(pixels[left] - pixels[right]) +
        Math.abs(pixels[left + 1] - pixels[right + 1]) +
        Math.abs(pixels[left + 2] - pixels[right + 2])
    );
}

function dilateStroke(
    stroke: Uint8Array,
    width: number,
    height: number,
    radius: number,
): Uint8Array {
    let current = stroke;

    for (let pass = 0; pass < radius; pass += 1) {
        const next = current.slice();

        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                const index = y * width + x;

                if (!current[index]) {
                    continue;
                }

                if (x > 0) {
                    next[index - 1] = 1;
                }

                if (x + 1 < width) {
                    next[index + 1] = 1;
                }

                if (y > 0) {
                    next[index - width] = 1;
                }

                if (y + 1 < height) {
                    next[index + width] = 1;
                }
            }
        }

        current = next;
    }

    return current;
}

/** The cut line is the stroke wall that touches the bleed. A logo inside the wall is left alone. */
function cutWall(
    barrier: Uint8Array,
    outside: Uint8Array,
    width: number,
    height: number,
): Uint8Array {
    const wall = new Uint8Array(barrier.length);
    const stack = new Int32Array(barrier.length);
    let pointer = 0;

    const push = (index: number) => {
        if (!barrier[index] || wall[index]) {
            return;
        }

        wall[index] = 1;
        stack[pointer] = index;
        pointer += 1;
    };

    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            const index = y * width + x;

            if (!barrier[index]) {
                continue;
            }

            const touchesOutside =
                (x > 0 && outside[index - 1]) ||
                (x + 1 < width && outside[index + 1]) ||
                (y > 0 && outside[index - width]) ||
                (y + 1 < height && outside[index + width]);

            if (touchesOutside) {
                push(index);
            }
        }
    }

    while (pointer > 0) {
        pointer -= 1;
        const current = stack[pointer];
        const x = current % width;
        const y = Math.floor(current / width);

        if (x > 0) {
            push(current - 1);
        }

        if (x + 1 < width) {
            push(current + 1);
        }

        if (y > 0) {
            push(current - width);
        }

        if (y + 1 < height) {
            push(current + width);
        }
    }

    return wall;
}

function floodOutside(
    barrier: Uint8Array,
    width: number,
    height: number,
): Uint8Array {
    const outside = new Uint8Array(width * height);
    const stack = new Int32Array(width * height);
    let pointer = 0;

    const push = (index: number) => {
        if (outside[index] || barrier[index]) {
            return;
        }

        outside[index] = 1;
        stack[pointer] = index;
        pointer += 1;
    };

    const seed = (index: number) => {
        if (outside[index]) {
            return;
        }

        outside[index] = 1;

        if (!barrier[index]) {
            stack[pointer] = index;
            pointer += 1;
        }
    };

    for (let x = 0; x < width; x += 1) {
        seed(x);
        seed((height - 1) * width + x);
    }

    for (let y = 0; y < height; y += 1) {
        seed(y * width);
        seed(y * width + width - 1);
    }

    while (pointer > 0) {
        pointer -= 1;
        const current = stack[pointer];
        const x = current % width;
        const y = Math.floor(current / width);

        if (x > 0) {
            push(current - 1);
        }

        if (x + 1 < width) {
            push(current + 1);
        }

        if (y > 0) {
            push(current - width);
        }

        if (y + 1 < height) {
            push(current + width);
        }
    }

    return outside;
}

/** A white logo is a hole in the cloth. The neck and armholes open onto the page, so they stay outside. */
function fillInteriorHoles(mask: Uint8Array, width: number, height: number) {
    const seen = new Uint8Array(mask.length);
    const stack = new Int32Array(mask.length);
    let pointer = 0;

    const push = (index: number) => {
        if (index < 0 || index >= mask.length || mask[index] || seen[index]) {
            return;
        }

        seen[index] = 1;
        stack[pointer] = index;
        pointer += 1;
    };

    for (let x = 0; x < width; x += 1) {
        push(x);
        push((height - 1) * width + x);
    }

    for (let y = 0; y < height; y += 1) {
        push(y * width);
        push(y * width + width - 1);
    }

    while (pointer > 0) {
        pointer -= 1;
        const current = stack[pointer];
        const x = current % width;
        const y = Math.floor(current / width);

        if (x > 0) {
            push(current - 1);
        }

        if (x + 1 < width) {
            push(current + 1);
        }

        if (y > 0) {
            push(current - width);
        }

        if (y + 1 < height) {
            push(current + width);
        }
    }

    for (let index = 0; index < mask.length; index += 1) {
        if (!mask[index] && !seen[index]) {
            mask[index] = 1;
        }
    }
}

function cutLineDistance(
    pixels: Uint8ClampedArray,
    distance: Uint16Array,
    width: number,
    height: number,
): number {
    const farthest = Math.max(4, Math.round(Math.min(width, height) * 0.1));
    const count = new Uint32Array(farthest + 1);
    const strong = new Uint32Array(farthest + 1);
    const sides = [
        new Uint8Array(farthest + 1),
        new Uint8Array(farthest + 1),
        new Uint8Array(farthest + 1),
        new Uint8Array(farthest + 1),
    ];

    for (let y = 1; y < height - 1; y += 1) {
        for (let x = 1; x < width - 1; x += 1) {
            const index = y * width + x;
            const ring = distance[index];

            if (ring < 2 || ring > farthest) {
                continue;
            }

            count[ring] += 1;

            if (edgeStrength(pixels, index, width) < 70) {
                continue;
            }

            strong[ring] += 1;
            sides[nearestSide(x, y, width, height)][ring] = 1;
        }
    }

    let best = 0;
    let bestScore = 0;

    for (let ring = 3; ring <= farthest; ring += 1) {
        if (count[ring] < Math.min(width, height) * 0.35) {
            continue;
        }

        const around =
            sides[0][ring] + sides[1][ring] + sides[2][ring] + sides[3][ring];

        if (around < 3) {
            continue;
        }

        const score = strong[ring] / count[ring];

        if (score > bestScore) {
            bestScore = score;
            best = ring;
        }
    }

    if (bestScore < 0.06) {
        return Math.max(3, Math.round(Math.min(width, height) * 0.035));
    }

    return best + 1;
}

function nearestSide(
    x: number,
    y: number,
    width: number,
    height: number,
): number {
    const left = x;
    const right = width - 1 - x;
    const top = y;
    const bottom = height - 1 - y;
    const nearest = Math.min(left, right, top, bottom);

    if (nearest === top) {
        return 0;
    }

    if (nearest === right) {
        return 1;
    }

    if (nearest === bottom) {
        return 2;
    }

    return 3;
}

function edgeStrength(
    pixels: Uint8ClampedArray,
    index: number,
    width: number,
): number {
    const offset = index * 4;
    let strongest = 0;

    for (const neighbor of [
        offset - 4,
        offset + 4,
        offset - width * 4,
        offset + width * 4,
    ]) {
        if (neighbor < 0 || neighbor + 2 >= pixels.length) {
            continue;
        }

        const difference =
            Math.abs(pixels[offset] - pixels[neighbor]) +
            Math.abs(pixels[offset + 1] - pixels[neighbor + 1]) +
            Math.abs(pixels[offset + 2] - pixels[neighbor + 2]);
        strongest = Math.max(strongest, difference);
    }

    return strongest;
}

function distanceToOutside(
    mask: Uint8Array,
    width: number,
    height: number,
): Uint16Array {
    const distance = new Uint16Array(mask.length);
    const far = 65535;

    for (let index = 0; index < mask.length; index += 1) {
        distance[index] = mask[index] ? far : 0;
    }

    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            relax(distance, x, y, width, height, -1, 0, -1, -1, 0, -1, 1, -1);
        }
    }

    for (let y = height - 1; y >= 0; y -= 1) {
        for (let x = width - 1; x >= 0; x -= 1) {
            relax(distance, x, y, width, height, 1, 0, 1, 1, 0, 1, -1, 1);
        }
    }

    for (let index = 0; index < distance.length; index += 1) {
        distance[index] =
            distance[index] === far ? 0 : Math.round(distance[index] / 3);
    }

    return distance;
}

function relax(
    distance: Uint16Array,
    x: number,
    y: number,
    width: number,
    height: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
    dx: number,
    dy: number,
) {
    const index = y * width + x;

    if (distance[index] === 0) {
        return;
    }

    let next = distance[index];
    next = Math.min(next, step(distance, x + ax, y + ay, width, height, 3));
    next = Math.min(next, step(distance, x + bx, y + by, width, height, 4));
    next = Math.min(next, step(distance, x + cx, y + cy, width, height, 3));
    next = Math.min(next, step(distance, x + dx, y + dy, width, height, 4));
    distance[index] = next;
}

function step(
    distance: Uint16Array,
    x: number,
    y: number,
    width: number,
    height: number,
    cost: number,
): number {
    if (x < 0 || y < 0 || x >= width || y >= height) {
        return cost;
    }

    return distance[y * width + x] + cost;
}

function cornerColor(
    pixels: Uint8ClampedArray,
    width: number,
    height: number,
): { r: number; g: number; b: number } {
    let red = 0;
    let green = 0;
    let blue = 0;
    let count = 0;
    const span = Math.max(2, Math.round(Math.min(width, height) * 0.04));

    for (let y = 0; y < span; y += 1) {
        for (let x = 0; x < span; x += 1) {
            for (const [sx, sy] of [
                [x, y],
                [width - 1 - x, y],
                [x, height - 1 - y],
                [width - 1 - x, height - 1 - y],
            ]) {
                const offset = (sy * width + sx) * 4;
                red += pixels[offset];
                green += pixels[offset + 1];
                blue += pixels[offset + 2];
                count += 1;
            }
        }
    }

    return { r: red / count, g: green / count, b: blue / count };
}

function isPaper(red: number, green: number, blue: number): boolean {
    return red > 242 && green > 242 && blue > 242;
}

function isBackground(
    red: number,
    green: number,
    blue: number,
    background: { r: number; g: number; b: number },
): boolean {
    if (red > 242 && green > 242 && blue > 242) {
        return true;
    }

    return (
        Math.abs(red - background.r) +
            Math.abs(green - background.g) +
            Math.abs(blue - background.b) <
        42
    );
}

type SampleBox = {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    area: number;
};

/**
 * A sleeve sometimes touches the body panel by a pixel or two. That joins them into
 * one shape, and the sleeve then prints under the hem. A nearly empty horizontal
 * row is the cut between those pieces.
 */
function separateStackedPieces(
    boxes: SampleBox[],
    mask: Uint8Array,
    width: number,
): SampleBox[] {
    const separated: SampleBox[] = [];

    for (const box of boxes) {
        const bands: Array<{ start: number; end: number }> = [];
        let bandStart = -1;

        for (let y = box.minY; y <= box.maxY; y += 1) {
            let ink = 0;

            for (let x = box.minX; x <= box.maxX; x += 1) {
                ink += mask[y * width + x];
            }

            const empty = ink < Math.max(2, (box.maxX - box.minX + 1) * 0.08);

            if (!empty && bandStart < 0) {
                bandStart = y;
            }

            if ((empty || y === box.maxY) && bandStart >= 0) {
                const end = empty ? y - 1 : y;

                if (end >= bandStart) {
                    bands.push({ start: bandStart, end });
                }

                bandStart = -1;
            }
        }

        if (bands.length < 2) {
            separated.push(box);
            continue;
        }

        for (const band of bands) {
            const piece = boxFromRows(box, band.start, band.end, mask, width);

            if (piece && piece.maxY - piece.minY > 3 && piece.area > 20) {
                separated.push(piece);
            }
        }
    }

    return separated;
}

function boxFromRows(
    box: SampleBox,
    start: number,
    end: number,
    mask: Uint8Array,
    width: number,
): SampleBox | null {
    let minX = box.maxX;
    let maxX = box.minX;
    let area = 0;

    for (let y = start; y <= end; y += 1) {
        for (let x = box.minX; x <= box.maxX; x += 1) {
            if (!mask[y * width + x]) {
                continue;
            }

            area += 1;

            if (x < minX) {
                minX = x;
            }

            if (x > maxX) {
                maxX = x;
            }
        }
    }

    if (area === 0 || maxX < minX) {
        return null;
    }

    return { minX, minY: start, maxX, maxY: end, area };
}

function components(
    mask: Uint8Array,
    width: number,
    height: number,
): Array<{
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    area: number;
}> {
    const seen = new Uint8Array(mask.length);
    const stack = new Int32Array(mask.length);
    const boxes: Array<{
        minX: number;
        minY: number;
        maxX: number;
        maxY: number;
        area: number;
    }> = [];

    for (let start = 0; start < mask.length; start += 1) {
        if (!mask[start] || seen[start]) {
            continue;
        }

        let pointer = 0;
        stack[pointer] = start;
        pointer += 1;
        seen[start] = 1;
        let minX = start % width;
        let maxX = minX;
        let minY = Math.floor(start / width);
        let maxY = minY;
        let area = 0;

        while (pointer > 0) {
            pointer -= 1;
            const current = stack[pointer];
            const x = current % width;
            const y = Math.floor(current / width);
            area += 1;

            if (x < minX) {
                minX = x;
            }

            if (x > maxX) {
                maxX = x;
            }

            if (y < minY) {
                minY = y;
            }

            if (y > maxY) {
                maxY = y;
            }

            const neighbors = [
                x > 0 ? current - 1 : -1,
                x + 1 < width ? current + 1 : -1,
                y > 0 ? current - width : -1,
                y + 1 < height ? current + width : -1,
            ];

            for (const next of neighbors) {
                if (next < 0 || !mask[next] || seen[next]) {
                    continue;
                }

                seen[next] = 1;
                stack[pointer] = next;
                pointer += 1;
            }
        }

        boxes.push({ minX, minY, maxX, maxY, area });
    }

    return boxes;
}

function loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () =>
            reject(new Error('The print preview could not be read.'));
        image.src = url;
    });
}
