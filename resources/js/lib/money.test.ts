import { describe, expect, it } from 'vitest';
import { estimateOrder, formatRM, toSen } from './money';

// Intl puts a no-break space after "RM"; compare with a plain one.
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('formatRM', () => {
    it('always shows two decimals', () => {
        expect(plain(formatRM(97.5))).toBe('RM 97.50');
        expect(plain(formatRM(35))).toBe('RM 35.00');
        expect(plain(formatRM('48.75'))).toBe('RM 48.75');
    });

    it('groups thousands', () => {
        expect(plain(formatRM(1350))).toBe('RM 1,350.00');
    });

    it('shows nothing owed for missing or broken values', () => {
        expect(plain(formatRM(null))).toBe('RM 0.00');
        expect(plain(formatRM(undefined))).toBe('RM 0.00');
        expect(plain(formatRM('abc'))).toBe('RM 0.00');
    });
});

describe('toSen', () => {
    it('converts ringgit without float drift', () => {
        expect(toSen(19.99)).toBe(1999);
        expect(toSen('32.50')).toBe(3250);
        expect(toSen(1.005)).toBe(101);
    });
});

describe('estimateOrder', () => {
    it('prices RM32.50 x 3 at RM97.50 with a RM48.75 deposit', () => {
        const estimate = estimateOrder([
            { unitPrice: 32.5, quantity: 3, depositRate: 0.5 },
        ]);

        expect(estimate).toEqual({
            total: 97.5,
            deposit: 48.75,
            remaining: 48.75,
        });
    });

    it('adds each product at its own deposit rate', () => {
        const estimate = estimateOrder([
            { unitPrice: 40, quantity: 2, depositRate: 0.5 },
            { unitPrice: 30, quantity: 1, depositRate: 0.3 },
        ]);

        expect(estimate).toEqual({ total: 110, deposit: 49, remaining: 61 });
    });

    it('is zero for an empty order', () => {
        expect(estimateOrder([])).toEqual({
            total: 0,
            deposit: 0,
            remaining: 0,
        });
    });
});
