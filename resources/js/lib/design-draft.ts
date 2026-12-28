import { browserStore } from './browser-store';
import type { DesignStep } from './design-history';

/**
 * Keeps a design that was left without saving. A phone's Back gesture cannot be stopped to ask "are you
 * sure?", so the work itself is kept in the browser and offered again when the same designer link is opened.
 */
export type DesignDraft = DesignStep & { savedAt: number };

const TTL_MS = 7 * 24 * 60 * 60 * 1000;
const store = browserStore<DesignDraft>('tailorease-design-draft');

/** What the designer was opened for. The name and the way back do not matter, and another account never matches. */
export function designDraftKey(
    userId: string,
    params: URLSearchParams,
): string {
    const about = ['design', 'order', 'model', 'raster'].map(
        (name) => params.get(name) ?? '',
    );

    return [userId, ...about].join('|');
}

export function isWorthKeeping(
    draft: DesignDraft | undefined,
    now = Date.now(),
): draft is DesignDraft {
    return (
        typeof draft?.savedAt === 'number' &&
        now - draft.savedAt < TTL_MS &&
        Array.isArray(draft.elements)
    );
}

export async function readDesignDraft(
    key: string,
): Promise<DesignDraft | null> {
    try {
        const draft = await store.read(key);

        return isWorthKeeping(draft) ? draft : null;
    } catch {
        return null;
    }
}

export async function writeDesignDraft(
    key: string,
    { elements, shirtColor, partColors }: DesignStep,
): Promise<void> {
    try {
        await store.write(key, {
            elements,
            shirtColor,
            partColors,
            savedAt: Date.now(),
        });
    } catch {
        // Private mode or a full disk: leaving then loses the design, as it would without this.
    }
}

export async function deleteDesignDraft(key: string): Promise<void> {
    try {
        await store.remove(key);
    } catch {
        // Nothing stored, or storage is unavailable.
    }
}
