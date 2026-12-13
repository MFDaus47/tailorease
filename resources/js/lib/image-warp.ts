import type { CurvePush, HalfId } from '@/lib/sheet-edit';

export const PUSH_RADIUS = 0.09;

type Point = { x: number; y: number };

/** How far the picture under a frame point slides. Coordinates are fractions of the full atlas. */
export function displacementAt(
    x: number,
    y: number,
    half: HalfId,
    pushes: CurvePush[],
): Point {
    let weight = 0;
    let dx = 0;
    let dy = 0;

    for (const push of pushes) {
        if (push.half !== half || (push.dx === 0 && push.dy === 0)) {
            continue;
        }

        const distance = Math.hypot(x - push.x, y - push.y);

        if (distance >= PUSH_RADIUS) {
            continue;
        }

        const t = 1 - distance / PUSH_RADIUS;
        const falloff = t * t * (3 - 2 * t);
        weight += falloff;
        dx += falloff * push.dx;
        dy += falloff * push.dy;
    }

    if (weight === 0) {
        return { x: 0, y: 0 };
    }

    return { x: dx / weight, y: dy / weight };
}

/**
 * Draw one frame from an already placed atlas, then slide nearby pixels along the curve pushes.
 * The frame rectangle itself does not move.
 */
export function paintWarpedHalf(
    context: CanvasRenderingContext2D,
    placed: HTMLCanvasElement,
    frameX: number,
    frameWidth: number,
    frameHeight: number,
    outputSize: number,
    half: HalfId,
    pushes: CurvePush[],
) {
    const relevant = pushes.some(
        (push) => push.half === half && (push.dx !== 0 || push.dy !== 0),
    );

    if (!relevant) {
        context.drawImage(
            placed,
            frameX,
            0,
            frameWidth,
            frameHeight,
            frameX,
            0,
            frameWidth,
            frameHeight,
        );

        return;
    }

    const sourceContext = placed.getContext('2d', { willReadFrequently: true });

    if (!sourceContext) {
        context.drawImage(
            placed,
            frameX,
            0,
            frameWidth,
            frameHeight,
            frameX,
            0,
            frameWidth,
            frameHeight,
        );

        return;
    }

    const source = sourceContext.getImageData(
        frameX,
        0,
        frameWidth,
        frameHeight,
    );
    const src = source.data;
    const width = frameWidth;
    const height = frameHeight;
    const radius = PUSH_RADIUS * outputSize;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;

    for (const push of pushes) {
        if (push.half !== half || (push.dx === 0 && push.dy === 0)) {
            continue;
        }

        const px = push.x * outputSize - frameX;
        const py = push.y * outputSize;
        minX = Math.min(minX, Math.floor(px - radius));
        minY = Math.min(minY, Math.floor(py - radius));
        maxX = Math.max(maxX, Math.ceil(px + radius));
        maxY = Math.max(maxY, Math.ceil(py + radius));
    }

    minX = Math.max(0, minX);
    minY = Math.max(0, minY);
    maxX = Math.min(width, maxX);
    maxY = Math.min(height, maxY);

    context.drawImage(
        placed,
        frameX,
        0,
        frameWidth,
        frameHeight,
        frameX,
        0,
        frameWidth,
        frameHeight,
    );

    if (maxX <= minX || maxY <= minY) {
        return;
    }

    const output = context.createImageData(maxX - minX, maxY - minY);
    const dst = output.data;

    for (let y = minY; y < maxY; y += 1) {
        for (let x = minX; x < maxX; x += 1) {
            const slide = displacementAt(
                (frameX + x) / outputSize,
                y / outputSize,
                half,
                pushes,
            );
            const pixel = sample(
                src,
                width,
                height,
                x - slide.x * outputSize,
                y - slide.y * outputSize,
            );
            const offset = ((y - minY) * (maxX - minX) + (x - minX)) * 4;
            dst[offset] = pixel[0];
            dst[offset + 1] = pixel[1];
            dst[offset + 2] = pixel[2];
            dst[offset + 3] = pixel[3];
        }
    }

    context.putImageData(output, frameX + minX, minY);
}

function sample(
    src: Uint8ClampedArray,
    width: number,
    height: number,
    x: number,
    y: number,
): [number, number, number, number] {
    if (x < 0 || y < 0 || x >= width - 1 || y >= height - 1) {
        return [255, 255, 255, 255];
    }

    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = x - x0;
    const ty = y - y0;
    const index = (column: number, row: number) => (row * width + column) * 4;
    const blend = (channel: number) => {
        const i00 = index(x0, y0) + channel;
        const i10 = index(x0 + 1, y0) + channel;
        const i01 = index(x0, y0 + 1) + channel;
        const i11 = index(x0 + 1, y0 + 1) + channel;

        return (
            src[i00] * (1 - tx) * (1 - ty) +
            src[i10] * tx * (1 - ty) +
            src[i01] * (1 - tx) * ty +
            src[i11] * tx * ty
        );
    };

    return [blend(0), blend(1), blend(2), blend(3)];
}
