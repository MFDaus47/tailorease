import { describe, expect, it } from 'vitest';
import { clearColour, cutOut } from './cut-out';
import type { Rgb } from './cut-out';

const COLOURS: Record<string, [number, number, number, number]> = {
    w: [255, 255, 255, 255],
    r: [200, 30, 30, 255],
    k: [0, 0, 0, 255],
    // Halfway between white and red, as the edge of a drawn logo is.
    e: [235, 200, 200, 255],
    '.': [0, 0, 0, 0],
};

/** A small picture, one letter to a pixel. */
function picture(...rows: string[]) {
    return new Uint8ClampedArray(
        rows.flatMap((row) => [...row].flatMap((letter) => COLOURS[letter])),
    );
}

const alpha = (pixels: Uint8ClampedArray, width: number) =>
    pixels
        .filter((_, index) => index % 4 === 3)
        .reduce<string[]>((rows, value, index) => {
            const row = Math.floor(index / width);
            rows[row] =
                (rows[row] ?? '') +
                (value === 0 ? '.' : value === 255 ? '#' : '+');

            return rows;
        }, []);

describe('cutOut', () => {
    it('clears the colour around a logo and keeps the same colour inside it', () => {
        const pixels = picture('wwwww', 'wrrrw', 'wrwrw', 'wrrrw', 'wwwww');

        expect(cutOut(pixels, 5, 5).result).toBe('removed');
        expect(alpha(pixels, 5)).toEqual([
            '.....',
            '.###.',
            '.###.',
            '.###.',
            '.....',
        ]);
    });

    it('works for a background of any colour, and leaves white lettering alone', () => {
        const pixels = picture('rrrrr', 'rwrwr', 'rwwwr', 'rwrwr', 'rrrrr');

        cutOut(pixels, 5, 5);

        expect(alpha(pixels, 5)).toEqual([
            '.....',
            '.#.#.',
            '.###.',
            '.#.#.',
            '.....',
        ]);
    });

    it('leaves a picture that is see-through already as it is, with its black parts', () => {
        const pixels = picture('.....', '.kkk.', '.krk.', '.kkk.', '.....');
        const before = [...pixels];

        expect(cutOut(pixels, 5, 5)).toEqual({ result: 'clear' });
        expect([...pixels]).toEqual(before);
    });

    it('does not eat into a photo that has no plain background', () => {
        const pixels = picture('wrkwr', 'krwrk', 'wkrkw', 'rwkwr', 'kwrkw');
        const before = [...pixels];

        expect(cutOut(pixels, 5, 5)).toEqual({ result: 'busy' });
        expect([...pixels]).toEqual(before);
    });

    it('takes the background out of a blended edge', () => {
        const pixels = picture('wwwww', 'weeew', 'werew', 'weeew', 'wwwww');

        cutOut(pixels, 5, 5);

        expect(alpha(pixels, 5)).toEqual([
            '.....',
            '.+++.',
            '.+#+.',
            '.+++.',
            '.....',
        ]);
        // What is left of the edge is redder than it was.
        const edge = pixels.subarray((5 + 1) * 4, (5 + 1) * 4 + 3);
        expect(edge[1]).toBeLessThan(200);
    });
});

describe('clearColour', () => {
    it('clears the colour inside the logo too', () => {
        const pixels = picture('.....', '.rrr.', '.rwr.', '.rrr.', '.....');

        clearColour(pixels, COLOURS.w.slice(0, 3) as Rgb);

        expect(alpha(pixels, 5)[2]).toBe('.#.#.');
    });
});
