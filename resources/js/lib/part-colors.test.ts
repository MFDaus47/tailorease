import { describe, expect, it } from 'vitest';
import { cleanPartColors, panelColor, partOfPanel } from './part-colors';

describe('part colours', () => {
    it('maps pattern pieces to a part', () => {
        expect(partOfPanel('front')).toBe('body');
        expect(partOfPanel('back')).toBe('body');
        expect(partOfPanel('sleeve_left')).toBe('sleeves');
        expect(partOfPanel('sleeve_right')).toBe('sleeves');
        expect(partOfPanel('collar')).toBe('collar');
    });

    it('falls back to the body colour', () => {
        expect(panelColor('sleeve_left', '#111111')).toBe('#111111');
        expect(panelColor('collar', '#111111', { sleeves: '#ff0000' })).toBe(
            '#111111',
        );
        expect(
            panelColor('sleeve_right', '#111111', { sleeves: '#ff0000' }),
        ).toBe('#ff0000');
        expect(panelColor('front', '#111111', { sleeves: '#ff0000' })).toBe(
            '#111111',
        );
    });

    it('ignores a malformed colour', () => {
        expect(panelColor('collar', '#111111', { collar: 'red' })).toBe(
            '#111111',
        );
    });

    it('drops colours that match the body or are malformed', () => {
        expect(
            cleanPartColors(
                { sleeves: '#AA0000', collar: '#111111' },
                '#111111',
            ),
        ).toEqual({ sleeves: '#AA0000' });
        expect(cleanPartColors({ collar: 'nope' }, '#111111')).toEqual({});
        expect(cleanPartColors(null, '#111111')).toEqual({});
    });
});
