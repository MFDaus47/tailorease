import type { PendingVisit } from '@inertiajs/core';

/**
 * True when a visit takes the person away from the page they are on. A poll, `router.reload()` and a prefetch
 * are visits too, but they happen in the background and nothing on the page is lost.
 */
export function leavesPage(
    visit: Pick<PendingVisit, 'method' | 'async' | 'prefetch'>,
): boolean {
    return visit.method === 'get' && !visit.async && !visit.prefetch;
}
