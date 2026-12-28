import { describe, expect, it } from 'vitest';
import { draftMatches, withTeam } from './order-draft';
import type { OrderDraft } from './order-draft';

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

describe('withTeam', () => {
    const order: OrderDraft = {
        savedAt: 1,
        orderName: 'Home kit',
        notes: '',
        dueDate: null,
        trimColor: '#ffffff',
        fulfilment: 'pickup',
        deliveryAddress: '',
        product: 'polo',
        hadFile: false,
        items: [
            { productId: 'polo', sizes: { S: 0, M: 4 }, codes: ['S', 'M'] },
            { productId: 'retro', sizes: { M: 5 }, codes: ['M'] },
        ],
    };
    const players = [
        { name: 'Aiman', number: '1', size: 'S' },
        { name: 'Danish', number: '2', size: 'M' },
        { name: '', number: '', size: 'M' },
    ];

    it('counts the quantities of that line from its list and leaves the rest of the form alone', () => {
        const next = withTeam(order, 0, players, 9);

        expect(next.items[0]).toMatchObject({
            players,
            sizes: { S: 1, M: 1 },
        });
        expect(next.items[1]).toEqual(order.items[1]);
        expect(next).toMatchObject({ orderName: 'Home kit', savedAt: 9 });
    });

    it('keeps the quantities when the list is put away', () => {
        const next = withTeam(withTeam(order, 0, players), 0, null);

        expect(next.items[0]).toMatchObject({
            players: null,
            sizes: { S: 1, M: 1 },
        });
    });
});
