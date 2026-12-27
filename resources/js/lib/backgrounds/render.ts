import type { Panel } from '../garment-template';
import { flattenPath, polygonBounds } from '../outline-geometry';
import { noiseFrom, Pen, randomFrom } from './geometry';
import type { Area } from './geometry';
import { drawPattern } from './patterns';
import type { Ink } from './patterns';
import { cleanRecipe, recipeFor } from './recipe';
import type { BackgroundRecipe } from './recipe';

/**
 * Turns a recipe into painted shapes for one pattern piece. The canvas, the 3D shirt and the shop's
 * print file all paint this same list.
 *
 * Every colour here is solid. A fade is a gradient from the pattern colour to the cloth colour, not a
 * see-through shape, because see-through artwork is what print software most often gets wrong.
 */

export type Stop = { at: number; color: string };

export type PaintedShape = {
    path: string;
    /** One colour, or a gradient that runs down the piece from its top edge to its hem. */
    fill: string | Stop[];
    stroke?: number;
    holes?: boolean;
};

/** A little of the pattern stays visible where it has faded out, so the cloth never looks unfinished. */
const FADED = 0.07;

const channels = (hex: string) =>
    [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));

/** `share` of `over` laid on `under`, as a solid colour. */
export function blend(under: string, over: string, share: number): string {
    const a = channels(under);
    const b = channels(over);

    return `#${a
        .map((value, index) =>
            Math.round(value + (b[index] - value) * share)
                .toString(16)
                .padStart(2, '0'),
        )
        .join('')}`;
}

/** How strong the pattern is at a height on the piece, where 0 is the top edge and 1 the hem. */
export function fadeAt(recipe: BackgroundRecipe, height: number): number {
    const { fade, reach } = recipe;
    const soft = (away: number) => {
        const t = Math.min(1, Math.max(0, 1 - away / reach));

        return FADED + (1 - FADED) * t * t * (3 - 2 * t);
    };

    switch (fade) {
        case 'up':
            return soft(1 - height);
        case 'down':
            return soft(height);
        case 'ends':
            return soft(Math.min(height, 1 - height) * 2);
        case 'middle':
            return soft(Math.abs(height - 0.5) * 2);
        default:
            return 1;
    }
}

function inkColor(
    recipe: BackgroundRecipe,
    ink: Ink,
    cloth: string,
): PaintedShape['fill'] {
    const at = (height: number) => {
        const own =
            recipe.colorMode === 'blend'
                ? blend(recipe.colors[0], recipe.colors[1], height)
                : recipe.colors[ink.tone];

        return blend(
            cloth,
            own,
            fadeAt(recipe, height) * recipe.strength * ink.level,
        );
    };

    if (recipe.fade === 'none' && recipe.colorMode === 'mix') {
        return at(0);
    }

    return Array.from({ length: 13 }, (_, index) => ({
        at: index / 12,
        color: at(index / 12),
    }));
}

/** Scratches and grains in the cloth colour, thicker in some places than others. */
function wear(area: Area, amount: number, seed: number): string {
    const pen = new Pen(area);
    const random = randomFrom(seed + 101);
    const patch = noiseFrom(seed + 57);
    const count = (area.width * area.height) / 26;

    for (let index = 0; index < count; index += 1) {
        const x = area.x + random() * area.width;
        const y = area.y + random() * area.height;
        const bare =
            patch(x / 150, y / 150) * 0.6 +
            patch(x / 42, y / 42) * 0.3 +
            patch(x / 11, y / 11) * 0.22;

        if (bare + random() * 0.16 < 1.02 - amount * 0.42) {
            continue;
        }

        // Threads that run down or across the cloth, with crumbs of missing ink between them.
        const kind = random();
        const long = 3 + random() ** 2 * 26;
        const thin = 0.6 + random() * 1.9;
        const crumb = 1.5 + random() ** 2 * 7;
        const [w, h] =
            kind < 0.38
                ? [thin, long]
                : kind < 0.6
                  ? [long, thin]
                  : [crumb, crumb * (0.6 + random() * 0.8)];
        const jag = () => (random() - 0.5) * Math.min(w, h) * 0.8;

        pen.polygon([
            [x, y + jag()],
            [x + w * 0.55, y + jag()],
            [x + w + jag(), y + h * 0.3],
            [x + w + jag(), y + h],
            [x + w * 0.4, y + h + jag()],
            [x + jag(), y + h * 0.6],
        ]);
    }

    return pen.path;
}

/** Panels down both side seams. The front and back halves meet at the seam as one stripe. */
function sidePanels(
    recipe: BackgroundRecipe,
    panel: Panel,
    area: Area,
    cloth: string,
): PaintedShape[] {
    if (
        recipe.sides === 'none' ||
        (panel.id !== 'front' && panel.id !== 'back')
    ) {
        return [];
    }

    const outline = flattenPath(panel.outline);
    const box = polygonBounds(outline) ?? {
        x: 0,
        y: 0,
        width: panel.widthMm,
        height: panel.heightMm,
    };
    // The widest point of the piece is the underarm; the side seam runs from there to the hem.
    const underarm = outline.reduce(
        (widest, point) => (point.x < widest.x ? point : widest),
        outline[0] ?? { x: 0, y: panel.heightMm * 0.3 },
    ).y;
    const hem = area.y + area.height;
    const top = area.y;
    const length = panel.heightMm - underarm;
    const deep = box.width * 0.12;
    const line = box.width * 0.014;
    const fill: string[] = [];
    const trim: string[] = [];
    const cut: string[] = [];

    for (const side of [-1, 1]) {
        const seam = side < 0 ? box.x : box.x + box.width;
        const outside = side < 0 ? area.x : area.x + area.width;
        const x = (inwards: number) =>
            Math.round((seam - side * inwards) * 10) / 10;
        const y = (share: number) =>
            Math.round((underarm + length * share) * 10) / 10;

        if (recipe.sides === 'curved') {
            const curve = (shift: number) =>
                `${x(deep * 0.35 + shift)} ${top}L${x(deep * 0.35 + shift)} ${y(-0.06)}C${x(deep * 0.5 + shift)} ${y(0.3)} ${x(deep * 0.75 + shift)} ${y(0.55)} ${x(deep * 1.9 + shift)} ${hem}`;
            fill.push(`M${outside} ${top}L${curve(0)}L${outside} ${hem}Z`);
            trim.push(
                `M${curve(0)}L${x(deep * 1.9 + line)} ${hem}C${x(deep * 0.75 + line)} ${y(0.55)} ${x(deep * 0.5 + line)} ${y(0.3)} ${x(deep * 0.35 + line)} ${y(-0.06)}L${x(deep * 0.35 + line)} ${top}Z`,
            );
        } else if (recipe.sides === 'stepped') {
            const steps: [number, number][] = [
                [0.45, top],
                [0.45, y(0.02)],
                [0.95, y(0.1)],
                [0.95, y(0.24)],
                [1.4, y(0.32)],
                [1.4, y(0.8)],
                [1.85, y(0.88)],
                [1.85, hem],
            ];
            const edge = (shift: number) =>
                steps.map(
                    ([share, height]) => `${x(deep * share + shift)} ${height}`,
                );
            fill.push(
                `M${outside} ${top}L${edge(0).join(' ')} ${outside} ${hem}Z`,
            );
            trim.push(
                `M${edge(line).join(' ')} ${edge(line * 2.4)
                    .reverse()
                    .join(' ')}Z`,
            );
        } else {
            fill.push(
                `M${outside} ${top}L${x(deep)} ${top} ${x(deep)} ${hem} ${outside} ${hem}Z`,
            );

            if (recipe.sides === 'slashed') {
                const slash = length * 0.022;
                const drop = Math.abs(outside - (seam - side * deep)) * 0.7;

                for (let index = 0; index < 4; index += 1) {
                    const from = y(0.42) + index * slash * 2.1;
                    cut.push(
                        `M${outside} ${from}L${x(deep)} ${from + drop} ${x(deep)} ${from + drop + slash} ${outside} ${from + slash}Z`,
                    );
                }

                const last = y(0.42) + 4 * slash * 2.1;
                trim.push(
                    `M${outside} ${last}L${x(deep)} ${last + drop} ${x(deep)} ${hem} ${outside} ${hem}Z`,
                );
            }
        }
    }

    return [
        { path: fill.join(''), fill: recipe.sideColor },
        { path: cut.join(''), fill: cloth },
        { path: trim.join(''), fill: recipe.trimColor },
    ].filter((shape) => shape.path !== '');
}

/** Drawing the shapes is the slow part, so they are kept while only colours or fades change. */
const drawn = new Map<string, { inks: Ink[]; wear: string }>();
const KEPT = 40;

function shapesFor(recipe: BackgroundRecipe, panel: Panel, area: Area) {
    const key = [
        recipe.pattern,
        recipe.scale,
        recipe.angle,
        recipe.seed,
        recipe.worn,
        panel.widthMm,
        panel.heightMm,
        panel.bleedMm,
    ].join('|');
    const known = drawn.get(key);

    if (known) {
        // Moving it to the end keeps the pieces in use and drops the oldest.
        drawn.delete(key);
        drawn.set(key, known);

        return known;
    }

    const made = {
        inks: drawPattern(recipe.pattern, area, recipe),
        wear: recipe.worn > 0 ? wear(area, recipe.worn, recipe.seed) : '',
    };

    if (drawn.size >= KEPT) {
        drawn.delete(drawn.keys().next().value as string);
    }

    drawn.set(key, made);

    return made;
}

/** Everything to paint on one piece, bottom first. Coordinates are millimetres on the piece. */
export function backgroundShapes(
    source: Partial<BackgroundRecipe>,
    panel: Panel,
    cloth: string,
): PaintedShape[] {
    const recipe = recipeFor(cleanRecipe(source), panel.id);

    if (!recipe.panels.includes(panel.id)) {
        return [];
    }

    const bleed = panel.bleedMm;
    const area: Area = {
        x: -bleed,
        y: -bleed,
        width: panel.widthMm + bleed * 2,
        height: panel.heightMm + bleed * 2,
    };
    const shapes = shapesFor(recipe, panel, area);
    const painted: PaintedShape[] = shapes.inks.map((ink) => ({
        path: ink.path,
        fill: inkColor(recipe, ink, cloth),
        stroke: ink.stroke,
        holes: ink.holes,
    }));

    if (shapes.wear) {
        painted.push({ path: shapes.wear, fill: cloth });
    }

    return [...painted, ...sidePanels(recipe, panel, area, cloth)];
}

/** The two sleeves are a mirrored pair, as they are cut. */
export function isMirrored(panel: Panel): boolean {
    return panel.id === 'sleeve_right';
}

const outlines = new Map<string, Path2D>();

function path2d(path: string): Path2D {
    const known = outlines.get(path);

    if (known) {
        return known;
    }

    const made = new Path2D(path);

    if (outlines.size >= KEPT * 4) {
        outlines.delete(outlines.keys().next().value as string);
    }

    outlines.set(path, made);

    return made;
}

/** Paint onto a canvas whose units are already millimetres on the piece. */
export function paintBackground(
    context: CanvasRenderingContext2D,
    recipe: Partial<BackgroundRecipe>,
    panel: Panel,
    cloth: string,
): void {
    context.save();

    if (isMirrored(panel)) {
        context.translate(panel.widthMm, 0);
        context.scale(-1, 1);
    }

    for (const shape of backgroundShapes(recipe, panel, cloth)) {
        let ink: string | CanvasGradient;

        if (typeof shape.fill === 'string') {
            ink = shape.fill;
        } else {
            ink = context.createLinearGradient(0, 0, 0, panel.heightMm);

            for (const stop of shape.fill) {
                ink.addColorStop(stop.at, stop.color);
            }
        }

        if (shape.stroke) {
            context.strokeStyle = ink;
            context.lineWidth = shape.stroke;
            context.lineCap = 'round';
            context.lineJoin = 'round';
            context.stroke(path2d(shape.path));
        } else {
            context.fillStyle = ink;
            context.fill(
                path2d(shape.path),
                shape.holes ? 'evenodd' : 'nonzero',
            );
        }
    }

    context.restore();
}

/** The same shapes as SVG, in millimetres. `id` keeps gradient names apart when pieces share a sheet. */
export function backgroundMarkup(
    recipe: Partial<BackgroundRecipe>,
    panel: Panel,
    cloth: string,
    id: string,
): string {
    const shapes = backgroundShapes(recipe, panel, cloth);

    if (shapes.length === 0) {
        return '';
    }

    const gradients: string[] = [];
    const paths = shapes.map((shape, index) => {
        let ink = shape.fill as string;

        if (typeof shape.fill !== 'string') {
            const name = `${id}-fade-${index}`;
            const stops = shape.fill
                .map(
                    (stop) =>
                        `<stop offset="${stop.at.toFixed(3)}" stop-color="${stop.color}" />`,
                )
                .join('');
            gradients.push(
                `<linearGradient id="${name}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${panel.heightMm}">${stops}</linearGradient>`,
            );
            ink = `url(#${name})`;
        }

        return shape.stroke
            ? `<path d="${shape.path}" fill="none" stroke="${ink}" stroke-width="${shape.stroke.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" />`
            : `<path d="${shape.path}" fill="${ink}"${shape.holes ? ' fill-rule="evenodd"' : ''} />`;
    });
    const defs = gradients.length ? `<defs>${gradients.join('')}</defs>` : '';
    const turn = isMirrored(panel)
        ? ` transform="translate(${panel.widthMm} 0) scale(-1 1)"`
        : '';

    return `<g${turn}>${defs}${paths.join('')}</g>`;
}
