/**
 * The picture a design is painted into before it goes on the 3D shirt: its size, its two layouts, and where the
 * drawing sits in it. Kept apart from the shirt itself, so a page that only prepares a design does not load the 3D code.
 */

/** Fallback garment used when a product has no model_path of its own. */
export const DEFAULT_MODEL_PATH = '/models/mens_t_shirt.glb';

export type PrintLayout = 'full' | 'sheet';

export type PixelRect = { x: number; y: number; width: number; height: number };

export type SheetImage = CanvasImageSource & { width: number; height: number };

export const ATLAS_SIZE = 1024;

/** Bounds of pixels that are not empty margin, so a flat mockup fills the shirt instead of its white border. */
function contentRect(
    image: SheetImage,
    sourceX: number,
    sourceY: number,
    sourceWidth: number,
    sourceHeight: number,
): PixelRect {
    const sampleWidth = Math.max(1, Math.min(sourceWidth, 256));
    const sampleHeight = Math.max(
        1,
        Math.round(sampleWidth * (sourceHeight / sourceWidth)),
    );
    const sample = document.createElement('canvas');
    sample.width = sampleWidth;
    sample.height = sampleHeight;
    const sampleContext = sample.getContext('2d', { willReadFrequently: true });

    if (!sampleContext) {
        return {
            x: sourceX,
            y: sourceY,
            width: sourceWidth,
            height: sourceHeight,
        };
    }

    sampleContext.drawImage(
        image,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        0,
        0,
        sampleWidth,
        sampleHeight,
    );

    let pixels: Uint8ClampedArray;

    try {
        pixels = sampleContext.getImageData(
            0,
            0,
            sampleWidth,
            sampleHeight,
        ).data;
    } catch {
        return {
            x: sourceX,
            y: sourceY,
            width: sourceWidth,
            height: sourceHeight,
        };
    }

    let minX = sampleWidth;
    let minY = sampleHeight;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < sampleHeight; y += 1) {
        for (let x = 0; x < sampleWidth; x += 1) {
            const offset = (y * sampleWidth + x) * 4;
            const alpha = pixels[offset + 3];
            const red = pixels[offset];
            const green = pixels[offset + 1];
            const blue = pixels[offset + 2];

            if (alpha < 16 || (red > 245 && green > 245 && blue > 245)) {
                continue;
            }

            if (x < minX) {
                minX = x;
            }

            if (y < minY) {
                minY = y;
            }

            if (x > maxX) {
                maxX = x;
            }

            if (y > maxY) {
                maxY = y;
            }
        }
    }

    if (maxX < minX || maxY < minY) {
        return {
            x: sourceX,
            y: sourceY,
            width: sourceWidth,
            height: sourceHeight,
        };
    }

    const scaleX = sourceWidth / sampleWidth;
    const scaleY = sourceHeight / sampleHeight;

    return {
        x: sourceX + minX * scaleX,
        y: sourceY + minY * scaleY,
        width: Math.max(1, (maxX - minX + 1) * scaleX),
        height: Math.max(1, (maxY - minY + 1) * scaleY),
    };
}

/** Rectangles actually stretched onto the shirt. Crop off uses each full half. */
export function measureSheet(
    image: SheetImage,
    crop: boolean,
): { left: PixelRect; right: PixelRect } {
    const halfWidth = image.width / 2;
    const left = { x: 0, y: 0, width: halfWidth, height: image.height };
    const right = {
        x: halfWidth,
        y: 0,
        width: image.width - halfWidth,
        height: image.height,
    };

    if (!crop) {
        return { left, right };
    }

    return {
        left: contentRect(image, left.x, left.y, left.width, left.height),
        right: contentRect(image, right.x, right.y, right.width, right.height),
    };
}
