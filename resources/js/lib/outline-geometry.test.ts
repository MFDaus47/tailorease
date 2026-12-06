import { describe, expect, it } from 'vitest';
import {
    bleedPath,
    flattenPath,
    offsetPolygon,
    polygonBounds,
} from './outline-geometry';

const square = 'M 10 10 L 110 10 L 110 210 L 10 210 Z';

describe('outline geometry', () => {
    it('reads lines and curves into points', () => {
        expect(flattenPath(square)).toHaveLength(4);
        expect(flattenPath('M 0 0 Q 50 100 100 0 L 100 50 Z', 8)).toHaveLength(
            1 + 8 + 1,
        );
        expect(flattenPath('M 0 0 C 0 50 50 50 50 0 Z', 10)).toHaveLength(11);
    });

    it('gives up on a path it cannot read', () => {
        expect(flattenPath('M 0 0 A 5 5 0 0 1 10 10 Z')).toEqual([]);
        expect(bleedPath('M 0 0 H 10', 5)).toBeNull();
    });

    it('pushes every edge out by the bleed, whichever way the outline runs', () => {
        for (const path of [square, 'M 10 10 L 10 210 L 110 210 L 110 10 Z']) {
            const out = polygonBounds(offsetPolygon(flattenPath(path), 10));

            expect(out).toEqual({ x: 0, y: 0, width: 120, height: 220 });
        }
    });

    it('does not spike at a very sharp corner', () => {
        const spike = [
            { x: 0, y: 0 },
            { x: 100, y: 5 },
            { x: 0, y: 10 },
        ];
        const out = polygonBounds(offsetPolygon(spike, 10));

        expect(out!.width).toBeLessThan(130);
    });
});
