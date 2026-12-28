import { describe, expect, it } from 'vitest';
import { maskOutline, shrinkMask } from './mask-outline';
import type { Point } from './mask-outline';

const draw = (rows: string[]) => ({
    mask: Uint8Array.from(rows.join(''), (cell) => (cell === '#' ? 1 : 0)),
    width: rows[0].length,
    height: rows.length,
});

const shape = (
    width: number,
    height: number,
    inside: (x: number, y: number) => boolean,
) =>
    Uint8Array.from({ length: width * height }, (_, index) =>
        inside(index % width, Math.floor(index / width)) ? 1 : 0,
    );

const area = (points: Point[]) =>
    Math.abs(
        points.reduce((sum, [x, y], index) => {
            const [nextX, nextY] = points[(index + 1) % points.length];

            return sum + x * nextY - nextX * y;
        }, 0) / 2,
    );

describe('maskOutline', () => {
    it('gives the four corners of a rectangle', () => {
        const { mask, width, height } = draw([
            '.......',
            '.#####.',
            '.#####.',
            '.#####.',
            '.......',
        ]);

        expect(maskOutline(mask, width, height)).toEqual([
            [1, 1],
            [5, 1],
            [5, 3],
            [1, 3],
        ]);
    });

    it('follows a notch, such as a neck opening', () => {
        const { mask, width, height } = draw([
            '###...###',
            '###...###',
            '###...###',
            '#########',
            '#########',
            '#########',
        ]);
        const outline = maskOutline(mask, width, height);

        expect(outline).toContainEqual([2, 0]);
        expect(outline).toContainEqual([6, 0]);
        // The bottom of the neck is not covered.
        expect(area(outline)).toBeLessThan(8 * 5 - 5);
    });

    it('takes the largest area and leaves specks out', () => {
        const { mask, width, height } = draw([
            '##.......',
            '.........',
            '...#####.',
            '...#####.',
            '...#####.',
        ]);

        expect(maskOutline(mask, width, height)[0]).toEqual([3, 2]);
    });

    it('keeps a curve close to its pixels with few points', () => {
        const mask = shape(
            400,
            400,
            (x, y) => Math.hypot(x - 200, y - 200) <= 150,
        );
        const outline = maskOutline(mask, 400, 400);

        expect(outline.length).toBeLessThan(80);
        expect(area(outline) / (Math.PI * 150 * 150)).toBeGreaterThan(0.985);
        outline.forEach(([x, y]) =>
            expect(Math.hypot(x - 200, y - 200)).toBeLessThanOrEqual(150),
        );
    });

    it('stays under the point limit on a ragged edge', () => {
        const mask = shape(300, 300, (x, y) => y > 20 + ((x * 7) % 13));

        expect(maskOutline(mask, 300, 300, 0.6, 100).length).toBeLessThan(101);
    });

    it('gives nothing for an empty mask or a line', () => {
        expect(maskOutline(new Uint8Array(9), 3, 3)).toEqual([]);
        expect(maskOutline(Uint8Array.from([0, 1, 1, 0]), 4, 1)).toEqual([]);
    });
});

describe('shrinkMask', () => {
    it('takes one pixel off every side, also at the border of the picture', () => {
        const { mask, width, height } = draw(['####', '####', '####', '....']);

        expect(Array.from(shrinkMask(mask, width, height)).join('')).toBe(
            '0000011000000000',
        );
    });
});
