import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DesignElement } from '../../types/designer';
import { paintOrder } from '../element-render';
import type { GarmentTemplate, Panel } from '../garment-template';
import { elementOnPanel } from '../production-doc';
import { buildElementLayoutSvg } from '../production-export';
import { COLOUR_SETS, tonesOf } from './colour-sets';
import {
    backgroundElement,
    cleanRecipe,
    DEFAULT_RECIPE,
    LIMITS,
    PATTERNS,
    recipeFor,
    SIDES,
} from './recipe';
import { backgroundMarkup, backgroundShapes, blend, fadeAt } from './render';

const load = (name: string): GarmentTemplate =>
    JSON.parse(
        readFileSync(`public/templates/${name}.json`, 'utf8'),
    ) as GarmentTemplate;

const polo = load('polo');
const muslimah = load('muslimah_long');
const panel = (template: GarmentTemplate, id: string) =>
    template.panels.find((item) => item.id === id) as Panel;
const front = panel(polo, 'front');
const CLOTH = '#0b1f4d';

describe('background recipe', () => {
    it('replaces unusable values, so a damaged design cannot hang the browser', () => {
        const recipe = cleanRecipe({
            pattern: 'nope' as never,
            colors: ['red', '#12345'] as never,
            scale: 0,
            angle: Number.NaN,
            worn: 99,
            seed: Infinity,
            panels: ['front', 'hood'] as never,
        });

        expect(recipe.pattern).toBe(DEFAULT_RECIPE.pattern);
        expect(recipe.colors).toEqual(DEFAULT_RECIPE.colors);
        expect(recipe.scale).toBe(LIMITS.scale.min);
        expect(recipe.angle).toBe(DEFAULT_RECIPE.angle);
        expect(recipe.worn).toBe(LIMITS.worn.max);
        expect(recipe.seed).toBe(DEFAULT_RECIPE.seed);
        expect(recipe.panels).toEqual(['front']);
    });

    it('is a layer on exactly the pieces it names, under everything else', () => {
        const background = backgroundElement('b', { panels: ['back'] });
        const logo = { id: 'a', type: 'shape', panel: 'back' } as DesignElement;

        expect(elementOnPanel(background, 'back')).toBe(true);
        expect(elementOnPanel(background, 'front')).toBe(false);
        expect(paintOrder([logo, background]).map((item) => item.id)).toEqual([
            'b',
            'a',
        ]);
    });
});

describe('background shapes', () => {
    it('draws the same recipe the same way, and a new arrangement differently', () => {
        const draw = (seed: number) =>
            backgroundMarkup({ pattern: 'leaves', seed }, front, CLOTH, 'x');

        expect(draw(4)).toBe(draw(4));
        expect(draw(4)).not.toBe(draw(5));
    });

    it('recolours without moving a single shape', () => {
        const paths = (colors: [string, string]) =>
            backgroundShapes({ colors }, front, CLOTH).map((s) => s.path);

        expect(paths(['#ff0000', '#00ff00'])).toEqual(
            paths(['#0000ff', '#ffff00']),
        );
    });

    it('draws nothing on a piece that was switched off', () => {
        expect(backgroundShapes({ panels: ['back'] }, front, CLOTH)).toEqual(
            [],
        );
    });

    it('fades towards the end the customer chose', () => {
        const at = (fade: 'up' | 'down' | 'ends' | 'middle', height: number) =>
            fadeAt(cleanRecipe({ fade, reach: 1 }), height);

        expect(at('up', 1)).toBeGreaterThan(at('up', 0));
        expect(at('down', 0)).toBeGreaterThan(at('down', 1));
        expect(at('ends', 0)).toBeGreaterThan(at('ends', 0.5));
        expect(at('middle', 0.5)).toBeGreaterThan(at('middle', 1));
    });

    it('puts side panels on the body only', () => {
        for (const { id } of SIDES.filter((side) => side.id !== 'none')) {
            const plain = { pattern: 'maze', worn: 0 } as const;
            const count = (piece: Panel, sides: typeof id | 'none') =>
                backgroundShapes({ ...plain, sides }, piece, CLOTH).length;
            const sleeve = panel(polo, 'sleeve_left');

            expect(count(front, id)).toBeGreaterThan(count(front, 'none'));
            expect(count(sleeve, id)).toBe(count(sleeve, 'none'));
        }
    });

    it('gives the sleeves their own pattern and colours, and leaves the body alone', () => {
        const sleeve = panel(polo, 'sleeve_left');
        const same = { pattern: 'maze', seed: 4 } as const;
        const own = {
            ...same,
            sleevePattern: 'camo',
            sleeveColors: ['#ff0000', '#00ff00'],
        } as const;
        const wanted = {
            pattern: 'camo',
            colors: ['#ff0000', '#00ff00'],
            seed: 4,
        } as const;
        const draw = (recipe: object, piece: Panel) =>
            backgroundShapes(recipe, piece, CLOTH);

        expect(draw(own, front)).toEqual(draw(same, front));
        expect(draw(own, sleeve)).toEqual(draw(wanted, sleeve));
        expect(draw(own, sleeve)).not.toEqual(draw(same, sleeve));
    });

    it('lets the sleeves follow the body when they have nothing of their own, or something unusable', () => {
        const recipe = cleanRecipe({
            sleevePattern: 'nope' as never,
            sleeveColors: ['#ff0000', 'red'],
        });

        expect(recipe.sleevePattern).toBeNull();
        expect(recipe.sleeveColors).toBeNull();
        expect(recipeFor(recipe, 'sleeve_right')).toEqual(recipe);
    });

    it('mixes colours, and picks tones that show on any cloth', () => {
        expect(blend('#000000', '#ffffff', 0.5)).toBe('#808080');

        for (const cloth of [
            '#ffffff',
            '#111111',
            ...COLOUR_SETS.map((s) => s.shirt),
        ]) {
            expect(tonesOf(cloth)).not.toContain(cloth);
        }
    });
});

describe('background in the print file', () => {
    // The smallest size with every extra on is the most shapes a customer can ask for.
    const busiest = {
        scale: LIMITS.scale.min,
        worn: LIMITS.worn.max,
        angle: 45,
        fade: 'ends',
        colorMode: 'blend',
        sides: 'slashed',
    } as const;

    for (const { id } of PATTERNS) {
        it(`${id} prints as solid vector shapes within the upload limit`, () => {
            const layout = buildElementLayoutSvg(
                muslimah,
                [backgroundElement('b', { ...busiest, pattern: id })],
                CLOTH,
            );

            expect(layout).toContain('linearGradient');
            expect(layout).not.toMatch(/NaN|Infinity|undefined/);
            expect(layout).not.toMatch(/<image|<mask|<filter|opacity/);
            // DesignerPage.tsx drops a layout over 11 million characters; leave most of that for pictures.
            expect(layout.length).toBeLessThan(9_000_000);

            const ids = [...layout.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
            expect(new Set(ids).size).toBe(ids.length);
        });
    }
});
