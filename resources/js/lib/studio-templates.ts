import type {
    DesignElement,
    ShapeElement,
    TextElement,
} from '../types/designer';
import { backgroundElement } from './backgrounds/recipe';
import type { BackgroundRecipe } from './backgrounds/recipe';
import type { GarmentTemplate, Panel, PanelId } from './garment-template';
import { safeFrame } from './panel-space';
import type { PartColors } from './part-colors';

/** A whole look: cloth colours and artwork, all in millimetres on the pattern pieces. */
export type Look = {
    shirtColor: string;
    partColors: PartColors;
    elements: DesignElement[];
};

type Layout = 'chest' | 'band' | 'badge' | 'corner';

type Spec = {
    id: string;
    name: string;
    blurb: string;
    body: string;
    sleeves?: string;
    collar?: string;
    /** Lettering colour. */
    ink: string;
    /** Stripes and badges. */
    accent: string;
    font: string;
    layout: Layout;
    /** A pattern printed under everything else. */
    background?: Partial<BackgroundRecipe>;
};

// TODO(reezal): these are neutral starting looks with placeholder words ("TEAM NAME", "10").
// Swap in the shop's own colourways and house styles when they are known.
export const STUDIO_TEMPLATES: Spec[] = [
    {
        id: 'inferno',
        name: 'Inferno',
        blurb: 'Navy with rising flames',
        body: '#0b1f4d',
        ink: '#ffffff',
        accent: '#2980b9',
        font: 'Bebas Neue',
        layout: 'chest',
        background: {
            pattern: 'flames',
            colors: ['#24409a', '#1f7fd0'],
            fade: 'up',
            reach: 1,
            worn: 0.45,
        },
    },
    {
        id: 'rival',
        name: 'Rival',
        blurb: 'Red to teal, side panels',
        body: '#1a1450',
        collar: '#c0392b',
        ink: '#ffffff',
        accent: '#12a5bf',
        font: 'Oswald',
        layout: 'chest',
        background: {
            pattern: 'brush',
            colors: ['#ef2b2d', '#12a5bf'],
            colorMode: 'blend',
            fade: 'ends',
            reach: 0.9,
            sides: 'slashed',
            sideColor: '#12a5bf',
            trimColor: '#ef2b2d',
        },
    },
    {
        id: 'circuit',
        name: 'Circuit',
        blurb: 'Maze with stepped sides',
        body: '#0d2147',
        sleeves: '#8f1d14',
        ink: '#ffffff',
        accent: '#ffffff',
        font: 'Oswald',
        layout: 'chest',
        background: {
            pattern: 'maze',
            colors: ['#1c4a7c', '#2b6cb0'],
            trimColor: '#ffffff',
            fade: 'none',
            sides: 'stepped',
            sideColor: '#8f1d14',
            panels: ['front', 'back'],
        },
    },
    {
        id: 'garden',
        name: 'Garden',
        blurb: 'Leaves growing from the hem',
        body: '#0a1172',
        ink: '#ffffff',
        accent: '#e01b1b',
        font: 'Poppins',
        layout: 'corner',
        background: {
            pattern: 'leaves',
            colors: ['#e01b1b', '#ff6a3d'],
            fade: 'up',
            reach: 0.85,
        },
    },
    {
        id: 'clean',
        name: 'Clean',
        blurb: 'White, small chest mark',
        body: '#ffffff',
        ink: '#111111',
        accent: '#111111',
        font: 'Poppins',
        layout: 'corner',
    },
    {
        id: 'bold',
        name: 'Bold',
        blurb: 'Black with red sleeves',
        body: '#111111',
        sleeves: '#c0392b',
        collar: '#c0392b',
        ink: '#ffffff',
        accent: '#c0392b',
        font: 'Bebas Neue',
        layout: 'chest',
    },
    {
        id: 'retro',
        name: 'Retro',
        blurb: 'Cream with a chest band',
        body: '#f3ead6',
        sleeves: '#7a4a21',
        collar: '#7a4a21',
        ink: '#7a4a21',
        accent: '#7a4a21',
        font: 'Playfair Display',
        layout: 'band',
    },
    {
        id: 'sporty',
        name: 'Sporty',
        blurb: 'Blue, white sleeves',
        body: '#1f4e9c',
        sleeves: '#ffffff',
        collar: '#ffffff',
        ink: '#ffffff',
        accent: '#ffffff',
        font: 'Oswald',
        layout: 'band',
    },
    {
        id: 'varsity',
        name: 'Varsity',
        blurb: 'Navy and red, big number',
        body: '#0b1f4d',
        sleeves: '#c0392b',
        ink: '#ffffff',
        accent: '#c0392b',
        font: 'Oswald',
        layout: 'badge',
    },
    {
        id: 'club',
        name: 'Club',
        blurb: 'Green and gold',
        body: '#1e7a46',
        sleeves: '#e1b12c',
        collar: '#e1b12c',
        ink: '#ffffff',
        accent: '#e1b12c',
        font: 'Montserrat',
        layout: 'chest',
    },
    {
        id: 'night',
        name: 'Night',
        blurb: 'Dark, one bright accent',
        body: '#1a1a2e',
        ink: '#ffffff',
        accent: '#f39c12',
        font: 'Bebas Neue',
        layout: 'badge',
    },
    {
        id: 'sunset',
        name: 'Sunset',
        blurb: 'Warm orange, dark lettering',
        body: '#e67e22',
        sleeves: '#111111',
        ink: '#111111',
        accent: '#111111',
        font: 'Montserrat',
        layout: 'corner',
    },
];

let counter = 0;

function id(): string {
    counter += 1;

    return `el_${Date.now()}_${counter}`;
}

const base = (panel: PanelId) => ({
    units: 'mm' as const,
    panel,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    scaleX: 1,
    scaleY: 1,
});

function text(
    panel: PanelId,
    name: string,
    value: string,
    box: { x: number; y: number; width: number },
    fontSize: number,
    spec: Spec,
    extra: Partial<TextElement> = {},
): TextElement {
    return {
        ...base(panel),
        id: id(),
        type: 'text',
        name,
        x: box.x,
        y: box.y,
        width: box.width,
        height: fontSize * 1.2,
        text: value,
        fontSize,
        fontFamily: spec.font,
        fontStyle: 'normal',
        fontWeight: 'bold',
        textDecoration: '',
        fill: spec.ink,
        align: 'center',
        letterSpacing: 1,
        lineHeight: 1.1,
        curvature: 0,
        stroke: '',
        strokeWidth: 0,
        shadowColor: '#000000',
        shadowBlur: 0,
        shadowOffsetX: 0,
        shadowOffsetY: 0,
        textTransform: 'none',
        ...extra,
    };
}

function shape(
    panel: PanelId,
    name: string,
    shapeType: ShapeElement['shapeType'],
    box: { x: number; y: number; width: number; height: number },
    fill: string,
): ShapeElement {
    return {
        ...base(panel),
        id: id(),
        type: 'shape',
        name,
        shapeType,
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        fill,
        stroke: '',
        strokeWidth: 0,
        cornerRadius: 0,
    };
}

function panelOf(template: GarmentTemplate, panel: PanelId): Panel | null {
    return template.panels.find((item) => item.id === panel) ?? null;
}

/** Turns a spec into elements for this garment. A piece the garment does not have is skipped. */
export function buildLook(spec: Spec, template: GarmentTemplate): Look {
    const elements: DesignElement[] = spec.background
        ? [backgroundElement(id(), spec.background)]
        : [];
    const front = panelOf(template, 'front');
    const back = panelOf(template, 'back');

    if (front) {
        const frame = safeFrame(front);
        const fw = frame.width;
        const fh = frame.height;

        if (spec.layout === 'chest') {
            elements.push(
                text(
                    'front',
                    'Team name',
                    'TEAM NAME',
                    { x: frame.x, y: frame.y + fh * 0.3, width: fw },
                    // Kept clear of the side panels a background can have.
                    fw * (spec.background ? 0.115 : 0.16),
                    spec,
                ),
            );
        } else if (spec.layout === 'band') {
            // Two stripes with the name between them, below the armholes where the body is full width.
            const stripeW = fw * 0.86;
            const nameSize = fw * 0.1;
            const top = frame.y + fh * 0.36;
            const stripe = (label: string, y: number) =>
                shape(
                    'front',
                    label,
                    'rect',
                    {
                        x: frame.x + (fw - stripeW) / 2,
                        y,
                        width: stripeW,
                        height: fh * 0.025,
                    },
                    spec.accent,
                );

            elements.push(
                stripe('Top stripe', top),
                text(
                    'front',
                    'Team name',
                    'TEAM NAME',
                    { x: frame.x, y: top + fh * 0.05, width: fw },
                    nameSize,
                    spec,
                ),
                stripe(
                    'Bottom stripe',
                    top + fh * 0.05 + nameSize * 1.2 + fh * 0.025,
                ),
            );
        } else if (spec.layout === 'badge') {
            const size = fw * 0.38;

            elements.push(
                shape(
                    'front',
                    'Badge',
                    'circle',
                    {
                        x: frame.x + (fw - size) / 2,
                        y: frame.y + fh * 0.3,
                        width: size,
                        height: size,
                    },
                    spec.accent,
                ),
                text(
                    'front',
                    'Badge number',
                    '10',
                    {
                        x: frame.x + (fw - size) / 2,
                        y: frame.y + fh * 0.3 + (size - size * 0.5 * 1.2) / 2,
                        width: size,
                    },
                    size * 0.5,
                    spec,
                ),
            );
        } else {
            // The wearer's left chest, the same place the "Left chest" zone uses.
            elements.push(
                text(
                    'front',
                    'Team name',
                    'TEAM',
                    {
                        x: front.widthMm * 0.58,
                        y: front.heightMm * 0.2,
                        width: front.widthMm * 0.22,
                    },
                    front.widthMm * 0.04,
                    spec,
                ),
            );
        }
    }

    if (back) {
        const frame = safeFrame(back);
        const numberSize = frame.height * 0.3;
        const nameSize = frame.width * 0.09;

        elements.push(
            text(
                'back',
                'Name',
                'NAME',
                {
                    x: frame.x,
                    y: back.heightMm * 0.2,
                    width: frame.width,
                },
                nameSize,
                spec,
                { letterSpacing: 3 },
            ),
            text(
                'back',
                'Number',
                '10',
                {
                    x: frame.x,
                    y: back.heightMm * 0.2 + nameSize * 1.5,
                    width: frame.width,
                },
                numberSize,
                spec,
                { lineHeight: 1 },
            ),
        );
    }

    if (spec.sleeves === undefined) {
        // Plain sleeves get a thin stripe at the cuff so the look still has a detail there.
        for (const sleeveId of ['sleeve_left', 'sleeve_right'] as const) {
            const sleeve = panelOf(template, sleeveId);

            // A pattern is detail enough.
            if (sleeve && spec.layout !== 'corner' && !spec.background) {
                elements.push(
                    shape(
                        sleeveId,
                        'Cuff stripe',
                        'rect',
                        {
                            x: sleeve.widthMm * 0.2,
                            y: sleeve.heightMm * 0.78,
                            width: sleeve.widthMm * 0.6,
                            height: sleeve.heightMm * 0.06,
                        },
                        spec.accent,
                    ),
                );
            }
        }
    }

    const partColors: PartColors = {};

    if (spec.sleeves) {
        partColors.sleeves = spec.sleeves;
    }

    if (spec.collar) {
        partColors.collar = spec.collar;
    }

    return { shirtColor: spec.body, partColors, elements };
}
