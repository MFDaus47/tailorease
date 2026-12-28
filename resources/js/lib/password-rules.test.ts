import { describe, expect, it } from 'vitest';
import { passwordHint } from './password-rules';

const STRICT =
    'minlength: 12; required: lower; required: upper; required: digit; required: special;';

describe('passwordHint', () => {
    it('says every rule before anything is typed', () => {
        expect(passwordHint(STRICT)).toBe(
            'Use at least 12 characters, a small letter, a capital letter, a number and a symbol such as ! or @.',
        );
        expect(passwordHint('minlength: 8;')).toBe(
            'Use at least 8 characters.',
        );
    });

    it('says only what is missing while typing', () => {
        expect(passwordHint(STRICT, 'jersey')).toBe(
            'Still needs at least 12 characters, a capital letter, a number and a symbol such as ! or @.',
        );
        expect(passwordHint(STRICT, 'Jersey team 2026')).toBe(
            'This password is long and varied enough.',
        );
    });

    it('counts an emoji as one character, like the server', () => {
        expect(passwordHint('minlength: 3;', '👕👕')).toContain('at least 3');
        expect(passwordHint('minlength: 2;', '👕👕')).not.toContain('at least');
    });

    it('stays silent without rules', () => {
        expect(passwordHint('')).toBe('');
    });
});
