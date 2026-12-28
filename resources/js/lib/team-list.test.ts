import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
    checkPlayers,
    comparePlayers,
    countSizes,
    matchSize,
    playersFromRows,
    rowsFromText,
} from './team-list';
import { readXlsxRows } from './xlsx-rows';
import { openZip, packZip } from './zip';

const codes = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const p = (name: string, number: string, size: string) => ({
    name,
    number,
    size,
});
const text = (value: string) => new TextEncoder().encode(value);

/** A workbook with one sheet, whose tab is not in the usual file. */
const workbook = (rows: string, strings = '') =>
    packZip([
        {
            name: 'xl/workbook.xml',
            bytes: text(
                '<workbook><sheets><sheet name="Team" sheetId="1" r:id="rId9"/></sheets></workbook>',
            ),
        },
        {
            name: 'xl/_rels/workbook.xml.rels',
            bytes: text(
                '<Relationships><Relationship Id="rId9" Target="worksheets/other.xml"/></Relationships>',
            ),
        },
        { name: 'xl/sharedStrings.xml', bytes: text(`<sst>${strings}</sst>`) },
        {
            name: 'xl/worksheets/other.xml',
            bytes: text(
                `<worksheet><sheetData>${rows}</sheetData></worksheet>`,
            ),
        },
    ]);

describe('reading a list', () => {
    it('finds the columns by their headings, in any order, in English or Malay', () => {
        const { players } = playersFromRows(
            [
                ['Pasukan Bola 2026'],
                ['No.', 'Saiz', 'Nama', 'No. Jersi'],
                ['1', 'xl', 'Aiman', '07'],
                ['2', '2XL', ' Danish  Lee ', '#10'],
                ['3', '', '', ''],
            ],
            codes,
        );

        expect(players).toEqual([
            p('Aiman', '07', 'XL'),
            p('Danish Lee', '10', 'XXL'),
        ]);
    });

    it('takes name, number, size when there are no headings', () => {
        expect(
            playersFromRows([['Aiman', '7.0', 'medium']], codes).players,
        ).toEqual([p('Aiman', '7', 'M')]);
    });

    it('keeps a player whose size is not sold, and says so', () => {
        const { players, notes } = playersFromRows(
            [['Aiman', '7', '5XL']],
            codes,
        );

        expect(players).toEqual([p('Aiman', '7', '')]);
        expect(notes[0]).toContain('5XL');
    });

    it('reads what people paste', () => {
        const read = (value: string) =>
            playersFromRows(rowsFromText(value), codes).players;
        const both = [p('Ali Abu', '7', 'M'), p('Danish', '10', 'L')];

        expect(
            read('Name\tNumber\tSize\nAli Abu\t7\tM\nDanish\t10\tL'),
        ).toEqual(both);
        expect(read('Ali Abu, 7, M\r\n\r\nDanish, 10, L\r\n')).toEqual(both);
        expect(read('1. Ali Abu 7 M\n2) Danish - 10 - L')).toEqual(both);
        expect(read('"Ali Abu";7;M\nDanish;10;L')).toEqual(both);
    });

    it('treats the ways to write a size as one', () => {
        expect(matchSize(' xxl ', codes)).toBe('XXL');
        expect(matchSize('2XL', codes)).toBe('XXL');
        expect(matchSize('XXXL', ['3XL'])).toBe('3XL');
        expect(matchSize('Extra Large', codes)).toBe('XL');
        expect(matchSize('', codes)).toBe('');
    });
});

describe('reading an Excel file', () => {
    it('reads shared, inline and number cells, and leaves a gap for an empty one', async () => {
        const rows = await readXlsxRows(
            workbook(
                '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>M</t></is></c></row>' +
                    '<row r="2"><c r="A2" t="str"><f>A1</f><v>B&amp;B</v></c><c r="B2"><v>7</v></c><c r="C2" s="1"/></row>',
                '<si><r><t>Ai</t></r><r><t>man</t></r></si>',
            ),
        );

        expect(rows).toEqual([
            ['Aiman', '', 'M'],
            ['B&B', '7', ''],
        ]);
    });

    it('reads our own template, which has headings and no players', async () => {
        const rows = await readXlsxRows(
            new Blob([
                readFileSync('public/downloads/team-list-template.xlsx'),
            ]),
        );

        expect(rows[0]).toEqual(['Name', 'Number', 'Size']);
        expect(playersFromRows(rows, codes).players).toEqual([]);
    });

    it('says what to do with an old .xls', async () => {
        await expect(
            readXlsxRows(new Blob([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])])),
        ).rejects.toThrow('Save it as .xlsx');
    });

    it('refuses something that is not a spreadsheet', async () => {
        await expect(
            readXlsxRows(new Blob(['just some text that is not a zip file'])),
        ).rejects.toThrow();
    });
});

describe('a zip', () => {
    it('gives back what was put in', async () => {
        const blob = packZip([
            { name: 'a.ai', bytes: text('one') },
            { name: 'é.ai', bytes: text('two') },
        ]);
        const entries = openZip(new Uint8Array(await blob.arrayBuffer()), 100);

        expect(entries.map((entry) => entry.name)).toEqual(['a.ai', 'é.ai']);
        expect(new TextDecoder().decode(await entries[1].read())).toBe('two');
    });
});

describe('checking a list', () => {
    it('counts the sizes of real players only', () => {
        expect(
            countSizes(
                [p('A', '1', 'M'), p('', '', 'M'), p('B', '', 'L')],
                codes,
            ),
        ).toMatchObject({ M: 1, L: 1, XL: 0 });
    });

    it('stops a missing size and only warns about a shared number', () => {
        const { blocking, warnings } = checkPlayers(
            [p('Aiman', '7', 'M'), p('Danish', '7', ''), p('', '', '')],
            codes,
        );

        expect(blocking).toEqual([{ row: 1, message: 'Danish needs a size.' }]);
        expect(warnings[0].message).toBe(
            'Danish has the same number as Aiman (7).',
        );
    });

    it('describes a change by player, not by row', () => {
        expect(
            comparePlayers(
                [p('Aiman', '7', 'M'), p('Danish', '10', 'L')],
                [
                    p('Haziq', '1', 'S'),
                    p('Aiman', '7', 'L'),
                    p('Danish', '10', 'L'),
                ],
            ),
        ).toEqual(['Added Haziq #1 S', 'Aiman #7 M → Aiman #7 L']);
    });
});
