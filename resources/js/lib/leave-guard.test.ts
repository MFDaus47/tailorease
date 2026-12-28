import { describe, expect, it } from 'vitest';
import { leavesPage } from './leave-guard';

const visit = (over: Partial<Parameters<typeof leavesPage>[0]> = {}) => ({
    method: 'get' as const,
    async: false,
    prefetch: false,
    ...over,
});

describe('leavesPage', () => {
    it('is true for a link or a button that opens another page', () => {
        expect(leavesPage(visit())).toBe(true);
    });

    it('ignores the background refresh of the bell and the badges', () => {
        // router.reload() and usePoll() both send an async visit to the page that is already open.
        expect(leavesPage(visit({ async: true }))).toBe(false);
    });

    it('ignores a page that is only being fetched ahead of a click', () => {
        expect(leavesPage(visit({ async: true, prefetch: true }))).toBe(false);
        expect(leavesPage(visit({ prefetch: true }))).toBe(false);
    });

    it('ignores the form being sent', () => {
        expect(leavesPage(visit({ method: 'post' }))).toBe(false);
    });
});
