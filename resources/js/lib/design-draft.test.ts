import { describe, expect, it } from 'vitest';
import { designDraftKey, isWorthKeeping } from './design-draft';

const link = (query: string) => new URLSearchParams(query);

describe('a design left without saving', () => {
    it('comes back on the same link, whatever the order was called by then', () => {
        const first = link(
            'name=Team&model=/models/polo.glb&return=/order-form',
        );
        const again = link('model=/models/polo.glb&name=Team%202&return=/');

        expect(designDraftKey('7', again)).toBe(designDraftKey('7', first));
    });

    it('never crosses to another shirt, another design or another account', () => {
        const polo = designDraftKey('7', link('model=/models/polo.glb'));

        expect(designDraftKey('7', link('model=/models/retro.glb'))).not.toBe(
            polo,
        );
        expect(
            designDraftKey('7', link('model=/models/polo.glb&design=abc')),
        ).not.toBe(polo);
        expect(designDraftKey('8', link('model=/models/polo.glb'))).not.toBe(
            polo,
        );
    });

    it('is offered for a week', () => {
        const now = Date.UTC(2026, 11, 27);
        const day = 24 * 60 * 60 * 1000;
        const left = (days: number) => ({
            savedAt: now - days * day,
            elements: [],
            shirtColor: '#ffffff',
            partColors: {},
        });

        expect(isWorthKeeping(left(6), now)).toBe(true);
        expect(isWorthKeeping(left(8), now)).toBe(false);
        expect(isWorthKeeping(undefined, now)).toBe(false);
    });
});
