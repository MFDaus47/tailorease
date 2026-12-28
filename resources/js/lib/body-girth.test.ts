import { describe, expect, it } from 'vitest';
import { bodyGirth } from './body-girth';

/** Rings of points round a body, one per height: [height, half width, half depth], in metres. */
const body = (rings: [number, number, number][]) =>
    rings.flatMap(([y, halfWidth, halfDepth]) =>
        Array.from({ length: 72 }, (_, step) => {
            const angle = (step / 72) * Math.PI * 2;

            return {
                x: halfWidth * Math.sin(angle),
                y,
                z: halfDepth * Math.cos(angle),
            };
        }),
    );

describe('bodyGirth', () => {
    it('reads a flat piece straight across', () => {
        const across = bodyGirth(
            body([
                [0, 0.18, 0],
                [0.7, 0.18, 0],
            ]),
        );

        for (const x of [-0.18, -0.09, 0, 0.045, 0.18]) {
            expect(across(x, 0.35)).toBeCloseTo(0.5 + x / 0.36, 3);
        }
    });

    it('shows a chest logo at its real width', () => {
        // The polo: 362 x 283 mm round the body, on a front piece that is 540 mm wide.
        const across = bodyGirth(
            body([
                [0, 0.181, 0.1415],
                [0.7, 0.181, 0.1415],
            ]),
        );
        const read = (across(0.05, 0.4) - across(-0.05, 0.4)) * 540;

        // 100 mm of shirt reads close to 100 mm of the piece. Straight across it read 149 mm.
        expect(read).toBeGreaterThan(95);
        expect(read).toBeLessThan(115);
    });

    it('meets both side seams at the widest part', () => {
        const across = bodyGirth(
            body([
                [0, 0.181, 0.1415],
                [0.7, 0.181, 0.1415],
            ]),
        );

        expect(across(-0.181, 0.1)).toBeCloseTo(0, 3);
        expect(across(0.181, 0.1)).toBeCloseTo(1, 3);
    });

    it('still reaches most of the piece at a narrow waist', () => {
        // The muslimah dress is 276 mm wide at the waist and 362 mm at the widest.
        const across = bodyGirth(
            body([
                [0, 0.181, 0.133],
                [0.42, 0.138, 0.109],
                [0.85, 0.171, 0.09],
            ]),
        );
        const waist = across(0.138, 0.42) - across(-0.138, 0.42);

        // Its 640 mm piece is about 570 mm wide there. One ellipse for the whole dress read only 383 mm.
        expect(waist * 640).toBeGreaterThan(490);
        expect(waist).toBeLessThan(1);
    });
});
