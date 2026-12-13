import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('resources/css/app.css', 'utf8');

type Rgb = [number, number, number];

function block(selector: string): Record<string, string> {
    const start = css.indexOf(`\n${selector} {`);
    const end = css.indexOf('\n}\n', start);
    const tokens: Record<string, string> = {};

    for (const line of css.slice(start, end).split('\n')) {
        const match = line.match(/^\s+--([a-z0-9-]+):\s*(.+);$/);

        if (match) {
            tokens[match[1]] = match[2];
        }
    }

    return tokens;
}

/** A hex colour, or an rgba() laid over `under`. */
function colour(value: string, under?: Rgb): Rgb {
    if (value.startsWith('#')) {
        return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) as Rgb;
    }

    const parts = value.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);

    if (!parts || !under) {
        throw new Error(`Cannot read colour ${value}`);
    }

    const alpha = Number(parts[4]);

    return [1, 2, 3].map((i) =>
        Math.round(Number(parts[i]) * alpha + under[i - 1] * (1 - alpha)),
    ) as Rgb;
}

function luminance([r, g, b]: Rgb): number {
    const channel = (v: number) => {
        const s = v / 255;

        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };

    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function ratio(a: Rgb, b: Rgb): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);

    return (hi + 0.05) / (lo + 0.05);
}

const themes = { daylight: block(':root'), night: block('.dark') };

describe.each(Object.entries(themes))('%s theme contrast', (_name, t) => {
    const at = (token: string, under?: string) =>
        colour(t[token], under ? colour(t[under]) : undefined);

    it('keeps text readable on every surface it sits on', () => {
        const pairs: [string, string, number][] = [
            ['foreground', 'background', 7],
            ['foreground', 'card', 7],
            ['muted-foreground', 'background', 4.5],
            ['muted-foreground', 'card', 4.5],
            ['muted-foreground', 'muted', 4.5],
            ['primary-foreground', 'primary', 4.5],
            ['destructive-foreground', 'destructive', 4.5],
            ['sidebar-foreground', 'sidebar', 7],
            ['sidebar-muted', 'sidebar', 4.5],
            ['brass', 'card', 4.5],
            ['thread', 'card', 4.5],
            ['sage', 'card', 4.5],
            ['you', 'you-bg', 4.5],
            ['shop', 'shop-bg', 4.5],
            ['done', 'done-bg', 4.5],
            ['late', 'late-bg', 4.5],
            ['you', 'card', 4.5],
            ['shop', 'card', 4.5],
            ['done', 'card', 4.5],
            ['late', 'card', 4.5],
        ];

        for (const [fg, bg, min] of pairs) {
            expect(
                ratio(at(fg), at(bg)),
                `${fg} on ${bg}`,
            ).toBeGreaterThanOrEqual(min);
        }
    });

    it('draws the edge of a field and the focus ring clearly', () => {
        for (const under of ['card', 'background']) {
            expect(
                ratio(at('input'), at(under)),
                `input on ${under}`,
            ).toBeGreaterThanOrEqual(3);
        }

        expect(ratio(at('ring'), at('background'))).toBeGreaterThanOrEqual(3);
    });

    it('lifts a card off the page and wells off a card', () => {
        expect(
            ratio(at('card'), at('background')),
            'card on page',
        ).toBeGreaterThanOrEqual(1.2);
        expect(
            ratio(at('muted'), at('card')),
            'well in card',
        ).toBeGreaterThanOrEqual(1.2);

        const edge = colour(t.border, at('card'));

        expect(ratio(edge, at('card')), 'edge on card').toBeGreaterThanOrEqual(
            1.6,
        );
        expect(
            ratio(edge, at('background')),
            'edge on page',
        ).toBeGreaterThanOrEqual(1.6);
    });

    it('tells a status chip from the card under it', () => {
        for (const chip of ['you-bg', 'shop-bg', 'done-bg', 'late-bg']) {
            expect(ratio(at(chip), at('card')), chip).toBeGreaterThanOrEqual(
                1.25,
            );
        }
    });
});

describe('the dark hero panel', () => {
    it('stands off the night page', () => {
        const night = themes.night;

        expect(
            ratio(colour(night.stage), colour(night.background)),
        ).toBeGreaterThanOrEqual(1.25);
    });
});
