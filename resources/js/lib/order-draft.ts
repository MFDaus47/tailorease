import { browserStore } from './browser-store';
import { countSizes } from './team-list';
import type { Player } from './team-list';

/**
 * Keeps an unfinished order form alive while the customer is in the designer.
 *
 * The designer is a separate page, so leaving the form would otherwise drop the
 * quantities, due date, notes and any uploaded file. The draft is written just
 * before the visit and read once when the form comes back. It is not an
 * autosave: opening "New order" later starts clean.
 */

export type OrderDraft = {
    savedAt: number;
    orderName: string;
    notes: string;
    dueDate: string | null;
    trimColor: string;
    fulfilment: 'pickup' | 'delivery';
    deliveryAddress: string;
    /** The product the page was opened with, or null when it was opened without one. */
    product: string | null;
    items: {
        productId: string;
        sizes: Record<string, number>;
        /** The team list, or null when the line is ordered by quantity. Drafts from before it have none. */
        players?: Player[] | null;
        /** The product's name and sizes, so the designer can fill in the list without loading the catalog. */
        name?: string;
        codes?: string[];
    }[];
    /** An uploaded file was in the form when the customer left. */
    hadFile: boolean;
};

export type DraftFiles = {
    /** The picture, or the raster stand-in made for a vector file. */
    design: File | null;
    /** The AI, PDF, EPS or SVG the shop prints from. */
    vector: File | null;
};

const TTL_MS = 2 * 60 * 60 * 1000;
const store = browserStore<DraftFiles>('tailorease-order-draft');

const storageKey = (scope: string) => `tailorease.order-draft.${scope}`;

export function draftScope(orderId?: string | null): string {
    return orderId ? `edit:${orderId}` : 'new';
}

/**
 * A draft belongs to the form the customer left. Someone who left the designer another way and then picked a
 * different product wants that product, not the old form.
 */
export function draftMatches(
    draft: Pick<OrderDraft, 'product' | 'items'>,
    asked: string | null,
): boolean {
    return (
        asked === null ||
        asked === draft.product ||
        asked === draft.items[0]?.productId
    );
}

export function readDraft(scope: string): OrderDraft | null {
    try {
        const raw = window.sessionStorage.getItem(storageKey(scope));

        if (!raw) {
            return null;
        }

        const draft = JSON.parse(raw) as OrderDraft;

        if (
            typeof draft?.savedAt !== 'number' ||
            Date.now() - draft.savedAt > TTL_MS ||
            !Array.isArray(draft.items)
        ) {
            return null;
        }

        return draft;
    } catch {
        return null;
    }
}

export function writeDraft(scope: string, draft: OrderDraft): void {
    try {
        window.sessionStorage.setItem(storageKey(scope), JSON.stringify(draft));
    } catch {
        // Private mode or a full quota: the form simply starts fresh on return.
    }
}

/** The draft with another team list on one line. The line's quantities always follow its list. */
export function withTeam(
    draft: OrderDraft,
    line: number,
    players: Player[] | null,
    now = Date.now(),
): OrderDraft {
    return {
        ...draft,
        savedAt: now,
        items: draft.items.map((item, index) =>
            index === line
                ? {
                      ...item,
                      players,
                      sizes: players
                          ? countSizes(players, item.codes ?? [])
                          : item.sizes,
                  }
                : item,
        ),
    };
}

export function clearDraft(scope: string): void {
    try {
        window.sessionStorage.removeItem(storageKey(scope));
    } catch {
        // Nothing to clear.
    }

    void deleteFiles(scope);
}

/** Resolves false when the browser refused the file (too large, no storage). */
export async function saveFiles(
    scope: string,
    files: DraftFiles,
): Promise<boolean> {
    try {
        await store.write(scope, files);

        return true;
    } catch {
        return false;
    }
}

export async function takeFiles(scope: string): Promise<DraftFiles | null> {
    try {
        const files = await store.read(scope);
        await deleteFiles(scope);

        return files ?? null;
    } catch {
        return null;
    }
}

export async function deleteFiles(scope: string): Promise<void> {
    try {
        await store.remove(scope);
    } catch {
        // Nothing stored, or storage is unavailable.
    }
}
