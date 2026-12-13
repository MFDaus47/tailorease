import type { PanelId } from './garment-template';

/** Colours for the parts that can differ from the body. A part left out wears the body colour. */
export type PartColors = { sleeves?: string; collar?: string };

export type PartKey = 'body' | 'sleeves' | 'collar';

export const HEX = /^#[0-9a-f]{6}$/i;

/** The part of the shirt a pattern piece belongs to. */
export function partOfPanel(id: PanelId): PartKey {
    if (id === 'sleeve_left' || id === 'sleeve_right') {
        return 'sleeves';
    }

    return id === 'collar' ? 'collar' : 'body';
}

/** The cloth colour of one pattern piece. */
export function panelColor(
    id: PanelId,
    body: string,
    parts?: PartColors | null,
): string {
    const part = partOfPanel(id);
    const own = part === 'body' ? undefined : parts?.[part];

    return own && HEX.test(own) ? own : body;
}

/** Keep only well-formed colours that differ from the body, so a saved design stays small. */
export function cleanPartColors(
    parts: PartColors | null | undefined,
    body: string,
): PartColors {
    const out: PartColors = {};

    for (const key of ['sleeves', 'collar'] as const) {
        const value = parts?.[key];

        if (
            value &&
            HEX.test(value) &&
            value.toLowerCase() !== body.toLowerCase()
        ) {
            out[key] = value;
        }
    }

    return out;
}
