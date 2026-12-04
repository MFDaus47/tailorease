import { describe, expect, it } from 'vitest';
import { formatMyt, formatMytDate } from './datetime';

// Intl uses a narrow no-break space before am/pm in newer ICU versions; compare with a plain one.
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('formatMyt', () => {
    it('shows UTC times in Malaysia time (UTC+8)', () => {
        expect(plain(formatMyt('2026-12-04T16:30:00Z'))).toBe(
            '5 Dec 2026, 12:30 am',
        );
    });

    it('keeps the day Malaysia is on, not the UTC day', () => {
        expect(plain(formatMyt('2026-12-31T16:00:00Z'))).toBe(
            '1 Jan 2027, 12:00 am',
        );
    });

    it('shows nothing for a missing or broken time', () => {
        expect(formatMyt(null)).toBe('');
        expect(formatMyt('not a date')).toBe('');
    });
});

describe('formatMytDate', () => {
    it('shows only the Malaysian date', () => {
        expect(formatMytDate('2026-12-04T16:30:00Z')).toBe('5 Dec 2026');
    });
});
