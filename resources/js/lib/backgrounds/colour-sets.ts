import { blend } from './render';

/** Colours that work together: the shirt, the pattern, its second colour and the side panels. */
export type ColourSet = {
    name: string;
    shirt: string;
    colors: [string, string];
    side: string;
};

// TODO(reezal): neutral starting sets. Swap in the shop's own colourways when they are known.
export const COLOUR_SETS: ColourSet[] = [
    {
        name: 'Deep blue',
        shirt: '#0b1f4d',
        colors: ['#24409a', '#1f7fd0'],
        side: '#1f7fd0',
    },
    {
        name: 'Red on navy',
        shirt: '#0a1172',
        colors: ['#e01b1b', '#ff6a3d'],
        side: '#c0392b',
    },
    {
        name: 'Teal and red',
        shirt: '#1a1450',
        colors: ['#ef2b2d', '#12a5bf'],
        side: '#12a5bf',
    },
    {
        name: 'Blackout',
        shirt: '#111111',
        colors: ['#2a2a2a', '#4a4a4a'],
        side: '#c0392b',
    },
    {
        name: 'Black and gold',
        shirt: '#111111',
        colors: ['#8a6a1c', '#e1b12c'],
        side: '#e1b12c',
    },
    {
        name: 'Forest',
        shirt: '#0f3d26',
        colors: ['#1e7a46', '#e1b12c'],
        side: '#e1b12c',
    },
    {
        name: 'Maroon',
        shirt: '#4a0d18',
        colors: ['#8f1d2c', '#f3ead6'],
        side: '#f3ead6',
    },
    {
        name: 'Violet',
        shirt: '#2a1248',
        colors: ['#6b2fa0', '#d980a8'],
        side: '#d980a8',
    },
    {
        name: 'Sky',
        shirt: '#ffffff',
        colors: ['#bfe0f5', '#2980b9'],
        side: '#2980b9',
    },
    {
        name: 'Coral',
        shirt: '#f3ead6',
        colors: ['#f0a58a', '#c0392b'],
        side: '#c0392b',
    },
];

/** Two quieter or louder shades of the cloth, so a first pattern suits any shirt colour. */
export function tonesOf(cloth: string): [string, string] {
    const [red, green, blue] = [1, 3, 5].map((start) =>
        parseInt(cloth.slice(start, start + 2), 16),
    );
    const pale = (red * 299 + green * 587 + blue * 114) / 1000 > 150;
    const toward = pale ? '#000000' : '#ffffff';

    return [
        blend(cloth, toward, pale ? 0.13 : 0.2),
        blend(cloth, toward, pale ? 0.3 : 0.42),
    ];
}
