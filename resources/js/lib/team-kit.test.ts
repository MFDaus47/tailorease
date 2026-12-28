import { describe, expect, it } from 'vitest';
import type { DesignElement, TextElement } from '../types/designer';
import type { Panel } from './garment-template';
import {
    fitLetters,
    letterRoom,
    teamKitOf,
    withPlayer,
    withTeamKit,
} from './team-kit';

const back = {
    id: 'back',
    label: 'Back',
    widthMm: 540,
    heightMm: 720,
    safeMm: 20,
    bleedMm: 3,
} as Panel;

const add = (
    elements: DesignElement[],
    name: string,
    number: string,
    fontFamily = 'Oswald',
) => {
    let count = elements.length;

    return withTeamKit(
        elements,
        { name, number, fontFamily },
        back,
        '#ffffff',
        () => `el_${(count += 1)}`,
    ) as TextElement[];
};

describe('a name and number on the back', () => {
    it('puts the name above the number', () => {
        const [name, number] = add([], ' aiman ', '7');

        expect(name).toMatchObject({ name: 'Name', text: 'AIMAN' });
        expect(number).toMatchObject({ name: 'Number', text: '7' });
        expect(number.y).toBeGreaterThan(name.y + name.height);
        expect(teamKitOf([name, number])).toEqual({
            name: 'AIMAN',
            number: '7',
            fontFamily: 'Oswald',
        });
    });

    it('changes the lettering that is there instead of printing over it', () => {
        const [name, number] = add([], 'Aiman', '7');
        const moved = [name, { ...number, y: 400, fill: '#ff0000' }];
        const next = add(moved, 'Hafiz', '10', 'Poppins');

        expect(next).toHaveLength(2);
        expect(next[0]).toMatchObject({ id: name.id, text: 'HAFIZ' });
        expect(next[1]).toMatchObject({
            id: number.id,
            text: '10',
            fontFamily: 'Poppins',
            y: 400,
            fill: '#ff0000',
        });
    });

    it('takes off the line that was emptied, and leaves other artwork alone', () => {
        const logo = { id: 'logo', type: 'image' } as DesignElement;
        const both = add([logo], 'Aiman', '7');
        const next = add(both, '', '7');

        expect(next.map((element) => element.id)).toEqual(['logo', both[2].id]);
        expect(teamKitOf([logo])).toBeNull();
    });

    it('shrinks a long surname to fit the back', () => {
        const [short] = add([], 'Lee', '');
        const [long] = add([], 'Balasubramaniam', '');

        expect(long.fontSize).toBeLessThan(short.fontSize);
    });
});

describe('a player from the team list on the shirt', () => {
    const sample = add([], 'Aiman', '7');
    const other = { ...sample[0], id: 'motto', name: 'Motto', text: 'GO' };

    it('replaces the sample and nothing else', () => {
        const shirt = withPlayer(
            [...sample, other],
            {
                name: 'Danish',
                number: '10',
            },
            back,
        ) as TextElement[];

        expect(shirt.map((element) => element.text)).toEqual([
            'DANISH',
            '10',
            'GO',
        ]);
        expect(shirt[0].fontSize).toBe(sample[0].fontSize);
    });

    it('makes a long name smaller, and leaves out what a player does not have', () => {
        const shirt = withPlayer(
            sample,
            {
                name: 'Muhammad Firdaus Abdullah',
                number: '',
            },
            back,
        ) as TextElement[];

        expect(shirt).toHaveLength(1);
        expect(shirt[0].fontSize).toBeLessThan(sample[0].fontSize);
        expect(shirt[0].y).toBe(sample[0].y);
    });

    it('stays on the cloth where the armholes cut into the back', () => {
        const cut = {
            ...back,
            outline:
                'M 70 0 L 470 0 L 470 300 L 540 300 L 540 720 L 0 720 L 0 300 L 70 300 Z',
        } as Panel;

        // 400 mm of cloth at the name, and the full box further down.
        expect(letterRoom(sample[0], cut)).toBeCloseTo(300, 0);
        expect(letterRoom({ ...sample[0], y: 400 }, cut)).toBeCloseTo(405, 0);
        expect(letterRoom(sample[0], null)).toBe(sample[0].width);
    });

    // The same figures as PlayerSheet::fit gets in tests/Feature/TeamListTest.php.
    it('fits letters exactly like the print file', () => {
        expect(
            fitLetters('MUHAMMAD FIRDAUS ABDULLAH', 'Oswald', 50, 400, 3),
        ).toBeCloseTo(23.691, 2);
    });
});
