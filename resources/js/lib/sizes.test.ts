import { describe, expect, it } from 'vitest';
import {
    MAX_PER_SIZE,
    normalizeSizes,
    subtotalSen,
    sumSizes,
    unitPriceFor,
} from './sizes';

describe('sumSizes', () => {
    it('adds string quantities as numbers, not as joined text', () => {
        const stored = { XS: '0', S: '0', M: '4', L: '0', XL: '0', XXL: '0' };

        expect(sumSizes(stored as never)).toBe(4);
    });

    it('adds a mix of strings and numbers', () => {
        expect(
            sumSizes({
                XS: '4',
                S: 9,
                M: '12',
                L: 5,
                XL: 0,
                XXL: '0',
            } as never),
        ).toBe(30);
    });

    it('treats junk values as zero', () => {
        expect(
            sumSizes({
                XS: 'abc',
                S: null,
                M: undefined,
                L: -3,
                XL: 2.9,
                XXL: NaN,
            } as never),
        ).toBe(2);
    });
});

describe('normalizeSizes', () => {
    it('returns every size as a whole number', () => {
        expect(normalizeSizes({ M: '4' })).toEqual({
            XS: 0,
            S: 0,
            M: 4,
            L: 0,
            XL: 0,
            XXL: 0,
        });
    });

    it('ignores unknown sizes and a missing input', () => {
        expect(normalizeSizes({ XXXL: 9, S: 1 })).toEqual({
            XS: 0,
            S: 1,
            M: 0,
            L: 0,
            XL: 0,
            XXL: 0,
        });
        expect(normalizeSizes(undefined)).toEqual({
            XS: 0,
            S: 0,
            M: 0,
            L: 0,
            XL: 0,
            XXL: 0,
        });
    });

    it('clamps to the per-size maximum', () => {
        expect(normalizeSizes({ M: '999999' }).M).toBe(MAX_PER_SIZE);
    });
});

describe('a product with its own sizes', () => {
    const sizes = [
        { code: 'M', surcharge: 0, chest: null },
        { code: '3XL', surcharge: 5, chest: null },
    ];

    it('lists only its sizes, and counts them all', () => {
        expect(
            normalizeSizes({ M: '2', '3XL': 1, XS: 9 }, ['M', '3XL']),
        ).toEqual({
            M: 2,
            '3XL': 1,
        });
        expect(sumSizes({ M: 2, '3XL': 1 })).toBe(3);
    });

    it('adds the surcharge to the base price of that size only', () => {
        expect(unitPriceFor(30, sizes, 'M')).toBe(30);
        expect(unitPriceFor(30, sizes, '3XL')).toBe(35);
        expect(unitPriceFor(30, undefined, '3XL')).toBe(30);
    });

    it('prices a mix of sizes in sen', () => {
        expect(subtotalSen(30, sizes, { M: 2, '3XL': 1 })).toBe(9500);
    });
});
