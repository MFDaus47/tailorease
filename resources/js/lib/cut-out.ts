export type Rgb = [number, number, number];

/** How far a pixel may be from the background colour and still belong to it. JPEG leaves some noise in a plain colour. */
const NEAR = 34;
/** Up to here a pixel on the edge is a blend of the logo and the background. */
const BLEND = NEAR * 3;

export type CutOut =
    /** The background is see-through now. This was its colour. */
    | { result: 'removed'; colour: Rgb }
    /** It was see-through already. */
    | { result: 'clear' }
    /** A photo, or anything else without one plain colour around it. */
    | { result: 'busy' };

/**
 * Makes the plain colour around a logo see-through, in place. It starts at the border and stops where the logo
 * begins, so the same colour inside the logo stays.
 */
export function cutOut(
    pixels: Uint8ClampedArray,
    width: number,
    height: number,
): CutOut {
    const border: number[] = [];

    for (let x = 0; x < width; x += 1) {
        border.push(x, (height - 1) * width + x);
    }

    for (let y = 1; y < height - 1; y += 1) {
        border.push(y * width, y * width + width - 1);
    }

    const solid = border.filter((at) => pixels[at * 4 + 3] > 16);

    if (solid.length < border.length / 2) {
        return { result: 'clear' };
    }

    const colour = commonColour(pixels, solid);
    const start = solid.filter((at) => distance(pixels, at, colour) <= NEAR);

    if (start.length < solid.length * 0.6) {
        return { result: 'busy' };
    }

    // Every pixel goes on the list once at most, so it never outgrows the picture.
    const list = new Int32Array(width * height);
    const seen = new Uint8Array(width * height);
    let length = 0;

    const visit = (at: number) => {
        if (seen[at]) {
            return;
        }

        seen[at] = 1;

        if (distance(pixels, at, colour) <= NEAR) {
            list[length] = at;
            length += 1;
        } else {
            soften(pixels, at, colour);
        }
    };

    start.forEach(visit);

    while (length > 0) {
        length -= 1;
        const at = list[length];
        const x = at % width;
        pixels[at * 4 + 3] = 0;

        if (x > 0) {
            visit(at - 1);
        }

        if (x < width - 1) {
            visit(at + 1);
        }

        if (at >= width) {
            visit(at - width);
        }

        if (at < (height - 1) * width) {
            visit(at + width);
        }
    }

    return { result: 'removed', colour };
}

/** Makes a colour see-through wherever it is, such as in the holes of the letters. */
export function clearColour(pixels: Uint8ClampedArray, colour: Rgb): void {
    for (let at = 0; at < pixels.length / 4; at += 1) {
        if (distance(pixels, at, colour) <= NEAR) {
            pixels[at * 4 + 3] = 0;
        } else {
            soften(pixels, at, colour);
        }
    }
}

function distance(
    pixels: Uint8ClampedArray,
    at: number,
    [red, green, blue]: Rgb,
): number {
    return Math.hypot(
        pixels[at * 4] - red,
        pixels[at * 4 + 1] - green,
        pixels[at * 4 + 2] - blue,
    );
}

/** Takes the background out of a blended pixel, or a pale line stays around the logo. */
function soften(pixels: Uint8ClampedArray, at: number, colour: Rgb): void {
    const far = distance(pixels, at, colour);

    if (far >= BLEND) {
        return;
    }

    const share = Math.max(0.05, (far - NEAR) / (BLEND - NEAR));

    for (let channel = 0; channel < 3; channel += 1) {
        pixels[at * 4 + channel] =
            (pixels[at * 4 + channel] - colour[channel] * (1 - share)) / share;
    }

    pixels[at * 4 + 3] *= share;
}

/** The colour most of these pixels have, give or take the noise. */
function commonColour(pixels: Uint8ClampedArray, places: number[]): Rgb {
    const groups = new Map<number, [number, number, number, number]>();
    let best: [number, number, number, number] = [0, 0, 0, 0];

    for (const at of places) {
        const [red, green, blue] = pixels.subarray(at * 4, at * 4 + 3);
        const key = ((red >> 5) << 6) | ((green >> 5) << 3) | (blue >> 5);
        const group = groups.get(key) ?? [0, 0, 0, 0];
        group[0] += red;
        group[1] += green;
        group[2] += blue;
        group[3] += 1;
        groups.set(key, group);

        if (group[3] > best[3]) {
            best = group;
        }
    }

    return [best[0] / best[3], best[1] / best[3], best[2] / best[3]];
}
