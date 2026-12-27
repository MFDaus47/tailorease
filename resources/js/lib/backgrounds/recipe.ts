import type { BackgroundElement } from '@/types/designer';
import type { PanelId } from '../garment-template';
import { HEX, partOfPanel } from '../part-colors';

/**
 * A background is saved as a short recipe, never as a picture. The same recipe always draws the same
 * artwork, so it can be recoloured at any time and prints as sharp vector shapes at any size.
 */

export const PATTERNS = [
    { id: 'flames', label: 'Flames' },
    { id: 'leaves', label: 'Leaves' },
    { id: 'maze', label: 'Maze' },
    { id: 'brush', label: 'Brush' },
    { id: 'halftone', label: 'Halftone' },
    { id: 'shards', label: 'Shards' },
    { id: 'speed', label: 'Speed' },
    { id: 'contour', label: 'Contour' },
    { id: 'camo', label: 'Camo' },
    { id: 'hex', label: 'Hexagon' },
    { id: 'petals', label: 'Petals' },
    { id: 'plain', label: 'Plain fade' },
] as const;

export const FADES = [
    { id: 'none', label: 'No fade' },
    { id: 'up', label: 'Strong at hem' },
    { id: 'down', label: 'Strong at top' },
    { id: 'ends', label: 'Top and hem' },
    { id: 'middle', label: 'Middle only' },
] as const;

export const SIDES = [
    { id: 'none', label: 'None' },
    { id: 'straight', label: 'Straight' },
    { id: 'curved', label: 'Curved' },
    { id: 'slashed', label: 'Slashed' },
    { id: 'stepped', label: 'Stepped' },
] as const;

export type PatternId = (typeof PATTERNS)[number]['id'];
export type FadeId = (typeof FADES)[number]['id'];
export type SideId = (typeof SIDES)[number]['id'];

export type BackgroundRecipe = {
    pattern: PatternId;
    /** Pattern colour and second colour. The cloth colour underneath stays the part's own. */
    colors: [string, string];
    /** The sleeves' own pattern and colours. Null follows the body. */
    sleevePattern: PatternId | null;
    sleeveColors: [string, string] | null;
    /** `mix` scatters the second colour through the pattern; `blend` runs from the first at the top to the second at the hem. */
    colorMode: 'mix' | 'blend';
    /** 1 is the size the pattern was drawn for. */
    scale: number;
    /** Degrees, clockwise. */
    angle: number;
    /** 0 is invisible, 1 is the full colour. */
    strength: number;
    fade: FadeId;
    /** How far the pattern reaches before it has faded out, as a share of the piece. */
    reach: number;
    /** How much of the pattern is scratched away, 0 to 1. */
    worn: number;
    sides: SideId;
    sideColor: string;
    /** The line or block that finishes a side panel. */
    trimColor: string;
    /** Changes where everything lands, without changing the style. */
    seed: number;
    /** The pattern pieces it is printed on. */
    panels: PanelId[];
};

export const LIMITS = {
    scale: { min: 0.6, max: 2 },
    angle: { min: -90, max: 90 },
    strength: { min: 0.1, max: 1 },
    reach: { min: 0.2, max: 1 },
    worn: { min: 0, max: 1 },
} as const;

const PANELS: PanelId[] = [
    'front',
    'back',
    'sleeve_left',
    'sleeve_right',
    'collar',
];

export const DEFAULT_RECIPE: BackgroundRecipe = {
    pattern: 'flames',
    colors: ['#1f4e9c', '#2980b9'],
    sleevePattern: null,
    sleeveColors: null,
    colorMode: 'mix',
    scale: 1,
    angle: 0,
    strength: 1,
    fade: 'up',
    reach: 0.8,
    worn: 0,
    sides: 'none',
    sideColor: '#c0392b',
    trimColor: '#ffffff',
    seed: 1,
    panels: ['front', 'back', 'sleeve_left', 'sleeve_right'],
};

function within(
    value: unknown,
    { min, max }: { min: number; max: number },
    fallback: number,
): number {
    return typeof value === 'number' && Number.isFinite(value)
        ? Math.min(max, Math.max(min, value))
        : fallback;
}

function oneOf<T extends string>(
    value: unknown,
    options: readonly { id: T }[],
    fallback: T,
): T {
    return options.find((option) => option.id === value)?.id ?? fallback;
}

const hex = (value: unknown, fallback: string) =>
    typeof value === 'string' && HEX.test(value) ? value : fallback;

/**
 * Makes any saved value safe to draw. Designs are stored as the browser sent them, and a scale of 0
 * would otherwise ask for endless shapes in the browser of whoever opens the design next.
 */
export function cleanRecipe(
    value: Partial<BackgroundRecipe> | null | undefined,
): BackgroundRecipe {
    const from = value ?? {};
    const colors = Array.isArray(from.colors) ? from.colors : [];
    const sleeves = Array.isArray(from.sleeveColors) ? from.sleeveColors : [];

    return {
        pattern: oneOf(from.pattern, PATTERNS, DEFAULT_RECIPE.pattern),
        colors: [
            hex(colors[0], DEFAULT_RECIPE.colors[0]),
            hex(colors[1], DEFAULT_RECIPE.colors[1]),
        ],
        sleevePattern:
            PATTERNS.find((item) => item.id === from.sleevePattern)?.id ?? null,
        sleeveColors:
            hex(sleeves[0], '') && hex(sleeves[1], '')
                ? [sleeves[0], sleeves[1]]
                : null,
        colorMode: from.colorMode === 'blend' ? 'blend' : 'mix',
        scale: within(from.scale, LIMITS.scale, DEFAULT_RECIPE.scale),
        angle: within(from.angle, LIMITS.angle, DEFAULT_RECIPE.angle),
        strength: within(
            from.strength,
            LIMITS.strength,
            DEFAULT_RECIPE.strength,
        ),
        fade: oneOf(from.fade, FADES, DEFAULT_RECIPE.fade),
        reach: within(from.reach, LIMITS.reach, DEFAULT_RECIPE.reach),
        worn: within(from.worn, LIMITS.worn, DEFAULT_RECIPE.worn),
        sides: oneOf(from.sides, SIDES, DEFAULT_RECIPE.sides),
        sideColor: hex(from.sideColor, DEFAULT_RECIPE.sideColor),
        trimColor: hex(from.trimColor, DEFAULT_RECIPE.trimColor),
        seed: Math.round(
            within(from.seed, { min: 0, max: 1e9 }, DEFAULT_RECIPE.seed),
        ),
        panels: Array.isArray(from.panels)
            ? PANELS.filter((id) => from.panels?.includes(id))
            : [...DEFAULT_RECIPE.panels],
    };
}

/** The recipe as one piece wears it: the sleeves can have a pattern and colours of their own. */
export function recipeFor<T extends BackgroundRecipe>(
    recipe: T,
    panel: PanelId,
): T {
    if (partOfPanel(panel) !== 'sleeves') {
        return recipe;
    }

    return {
        ...recipe,
        pattern: recipe.sleevePattern ?? recipe.pattern,
        colors: recipe.sleeveColors ?? recipe.colors,
    };
}

/** The recipe as a layer of the design. It covers whole pieces, so its own box is not used. */
export function backgroundElement(
    id: string,
    recipe: Partial<BackgroundRecipe>,
): BackgroundElement {
    return {
        id,
        type: 'background',
        name: 'Background',
        units: 'mm',
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        rotation: 0,
        opacity: 1,
        locked: true,
        visible: true,
        scaleX: 1,
        scaleY: 1,
        ...cleanRecipe(recipe),
    };
}
