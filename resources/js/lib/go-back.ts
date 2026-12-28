import { router } from '@inertiajs/react';

type HistoryEntry = { url: string | null };

/** The part of the browser's Navigation API used here. TypeScript 5.9 does not know it yet. */
type NavigationApi = {
    currentEntry: { index: number } | null;
    entries(): HistoryEntry[];
};

/** Forms and steps that are over once you leave them. Back skips these, so nobody lands in a sent form. */
const FINISHED = [
    /^\/(designer|order-form)$/,
    /^\/orders\/[^/]+\/(edit|checkout|payment-success|payment-failed)$/,
    /^\/(login|register|forgot-password|reset-password|two-factor-challenge|email|user)(\/|$)/,
];

/** What a visitor can open. Anything else would only send them to the sign-in page again. */
const PUBLIC = /^\/($|cuts\/|help\/|privacy$)/;

function pathOf(url: string | null): string | null {
    return url === null ? null : new URL(url).pathname;
}

/**
 * How many pages back the last page worth returning to is, or 0 when there is none.
 * `entries` holds only this site's pages in this tab, so Back can never leave the site.
 */
export function stepsBack(
    entries: HistoryEntry[],
    index: number,
    signedIn: boolean,
): number {
    const here = pathOf(entries[index]?.url ?? null);

    for (let i = index - 1; i >= 0; i--) {
        const path = pathOf(entries[i].url);

        if (
            path !== null &&
            path !== here &&
            !FINISHED.some((form) => form.test(path)) &&
            (signedIn || PUBLIC.test(path))
        ) {
            return index - i;
        }
    }

    return 0;
}

/**
 * Return to the page the person came from, at the place they had scrolled to. When there is none (a shared link, a
 * QR code) or the browser is too old to say, open `fallback`, the page above this one.
 */
export function goBack(fallback: string, signedIn = true): void {
    const navigation = (window as { navigation?: NavigationApi }).navigation;
    const steps = navigation?.currentEntry
        ? stepsBack(
              navigation.entries(),
              navigation.currentEntry.index,
              signedIn,
          )
        : 0;

    if (steps === 0) {
        router.visit(fallback);

        return;
    }

    // Inertia shows a page from history as it was, so fetch it again: the order may have moved on since.
    const stop = router.on('navigate', () => {
        stop();
        router.reload();
    });
    window.history.go(-steps);
}
