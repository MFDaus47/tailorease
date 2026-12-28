import { describe, expect, it } from 'vitest';
import { contrast, inkOn, readsOn } from './contrast';
import { CLOTH_COLOURS } from './studio-parts';

describe('lettering on cloth', () => {
    it('measures contrast the way WCAG does', () => {
        expect(contrast('#ffffff', '#000000')).toBeCloseTo(21);
        expect(contrast('#1a1a2e', '#1a1a2e')).toBe(1);
        expect(contrast('#12', '#ffffff')).toBeNull();
    });

    it.each(CLOTH_COLOURS)('picks an ink that reads on $label', ({ hex }) => {
        expect(readsOn(inkOn(hex), hex)).toBe(true);
    });
});
