import { describe, expect, it } from 'vitest';
import { draftMatches } from './order-draft';

const draft = {
    product: 'polo',
    items: [{ productId: 'retro', sizes: { M: 5 } }],
};

describe('draftMatches', () => {
    it('gives the form back when the same page is opened again', () => {
        // Back from the designer returns to the address the customer left.
        expect(draftMatches(draft, 'polo')).toBe(true);
    });

    it('gives the form back when the designer returns to the first product in it', () => {
        expect(draftMatches(draft, 'retro')).toBe(true);
    });

    it('gives the form back when no product was asked for', () => {
        expect(draftMatches(draft, null)).toBe(true);
    });

    it('starts fresh when the customer picked another product meanwhile', () => {
        expect(draftMatches(draft, 'muslimah')).toBe(false);
    });
});
