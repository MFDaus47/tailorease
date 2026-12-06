/**
 * The shop's garment models, with the poster rendered from each one (public/garments) and the cloth colour
 * the poster was rendered in. A page that shows a garment without a live 3D view uses the poster, so the two
 * always match. Colours are the look of the product on screen; they are not an order's chosen colours.
 */

type Cut = { poster: string | null; colour: string };

const CUTS: Record<string, Cut> = {
    'polo.glb': { poster: '/garments/poster-polo.png', colour: '#1d6b4f' },
    'vneck_jersey.glb': {
        poster: '/garments/poster-vneck.png',
        colour: '#c8452b',
    },
    'collared_retro.glb': {
        poster: '/garments/poster-retro.png',
        colour: '#1d4a73',
    },
    'collared_retro2.glb': {
        poster: '/garments/poster-retro.png',
        colour: '#1d4a73',
    },
    'collarless_short.glb': {
        poster: '/garments/poster-collarless.png',
        colour: '#e0a21b',
    },
    'collarless_long.glb': { poster: null, colour: '#e0a21b' },
    'muslimah_long.glb': {
        poster: '/garments/poster-muslimah.png',
        colour: '#7a4a6a',
    },
    'mens_t_shirt.glb': { poster: null, colour: '#1d4a73' },
};

/** Cloth colours for a product that has no model of its own, picked from its name so it stays the same. */
const SPARE = ['#1d6b4f', '#c8452b', '#1d4a73', '#e0a21b', '#7a4a6a'];

function hash(text: string): number {
    let h = 0;

    for (const ch of text) {
        h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    }

    return h;
}

function fileOf(modelPath?: string | null): string {
    return (modelPath ?? '').split('?')[0].split('/').pop() ?? '';
}

export type Garment = {
    model: string | null;
    poster: string | null;
    colour: string;
};

/** What to draw for a product: its 3D model, the matching poster, and the cloth colour. `seed` is any stable text. */
export function garmentFor(
    modelPath: string | null | undefined,
    seed = '',
): Garment {
    const cut = CUTS[fileOf(modelPath)];

    return {
        model: modelPath || null,
        poster: cut?.poster ?? null,
        colour: cut?.colour ?? SPARE[hash(seed) % SPARE.length],
    };
}

/**
 * A product's picture for a card. The photos that ship with the app are third-party marketing mock-ups, so a
 * product that has a render of its model shows that. A picture the tailor uploaded is always shown as it is.
 */
export function productPicture(product: {
    image: string;
    modelPath?: string | null;
}): string {
    const shipped = product.image.startsWith('/products-images/');
    const poster = garmentFor(product.modelPath).poster;

    return shipped && poster ? poster : product.image;
}
