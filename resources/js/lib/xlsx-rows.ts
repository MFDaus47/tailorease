import { openZip } from './zip';

/**
 * The first sheet of an .xlsx as rows of text. The file is read in the browser and never sent anywhere: it only
 * fills in the table, which the customer checks before ordering. Formulas come back as their last result.
 */

/** A team list is a few KB. This leaves room for a logo or two pasted into the sheet. */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_UNPACKED_BYTES = 20 * 1024 * 1024;
const MAX_ROWS = 2000;
const MAX_COLUMNS = 50;

// Tag names can carry a prefix ("x:row") when the file was not written by Excel.
const tag = (name: string) =>
    new RegExp(
        `<(?:\\w+:)?${name}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}>)`,
        'g',
    );

const attribute = (attributes: string | undefined, name: string) =>
    attributes?.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`))?.[1];

const ENTITIES: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
};

const decode = (text: string) =>
    text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, code: string) => {
        if (code[0] !== '#') {
            return ENTITIES[code] ?? whole;
        }

        const point =
            code[1].toLowerCase() === 'x'
                ? parseInt(code.slice(2), 16)
                : Number(code.slice(1));

        return point <= 0x10ffff ? String.fromCodePoint(point) : '';
    });

/** All the text in a string item. Reading aids for Japanese (`rPh`) are not part of it. */
const textOf = (xml: string) =>
    [...xml.replace(tag('rPh'), '').matchAll(tag('t'))]
        .map((match) => decode(match[2] ?? ''))
        .join('');

const columnOf = (reference: string) =>
    [...reference.replace(/[^A-Z]/g, '')].reduce(
        (sum, letter) => sum * 26 + letter.charCodeAt(0) - 64,
        0,
    ) - 1;

export async function readXlsxRows(file: Blob): Promise<string[][]> {
    if (file.size > MAX_FILE_BYTES) {
        throw new Error('This file is bigger than 5 MB. Keep only the list.');
    }

    const bytes = new Uint8Array(await file.arrayBuffer());

    // The first bytes of every .xls from before Excel 2007, and of an .xlsx with a password on it.
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
        throw new Error(
            'This Excel file is an old .xls or has a password. Save it as .xlsx without a password and try again.',
        );
    }

    const entries = openZip(bytes, MAX_UNPACKED_BYTES);
    const read = async (name: string) => {
        const entry = entries.find((candidate) => candidate.name === name);

        return entry ? new TextDecoder().decode(await entry.read()) : null;
    };

    const sheet = await read(await firstSheet(read));

    if (sheet === null) {
        throw new Error('This file has no sheet we can read.');
    }

    const strings = [
        ...((await read('xl/sharedStrings.xml')) ?? '').matchAll(tag('si')),
    ].map((match) => textOf(match[2] ?? ''));
    const rows: string[][] = [];

    for (const row of sheet.matchAll(tag('row'))) {
        if (rows.length >= MAX_ROWS) {
            break;
        }

        const cells: string[] = [];

        for (const cell of (row[2] ?? '').matchAll(tag('c'))) {
            const reference = attribute(cell[1], 'r');
            const column = reference ? columnOf(reference) : cells.length;

            if (column < 0 || column >= MAX_COLUMNS) {
                continue;
            }

            while (cells.length < column) {
                cells.push('');
            }

            const inner = cell[2] ?? '';
            const type = attribute(cell[1], 't');
            const value = decode([...inner.matchAll(tag('v'))][0]?.[2] ?? '');
            cells[column] =
                type === 's'
                    ? (strings[Number(value)] ?? '')
                    : type === 'inlineStr'
                      ? textOf(inner)
                      : type === 'e'
                        ? ''
                        : value;
        }

        rows.push(cells);
    }

    return rows;
}

/** The sheet on the first tab. Its file is not always called sheet1.xml. */
async function firstSheet(
    read: (name: string) => Promise<string | null>,
): Promise<string> {
    const workbook = (await read('xl/workbook.xml')) ?? '';
    const links = (await read('xl/_rels/workbook.xml.rels')) ?? '';
    const id = [...workbook.matchAll(tag('sheet'))]
        .filter((match) => !attribute(match[1], 'state'))
        .map((match) => match[1]?.match(/\s\w+:id\s*=\s*["']([^"']*)/)?.[1])[0];
    const target = [...links.matchAll(tag('Relationship'))]
        .filter((match) => attribute(match[1], 'Id') === id)
        .map((match) => attribute(match[1], 'Target'))[0];

    return !target
        ? 'xl/worksheets/sheet1.xml'
        : target.startsWith('/')
          ? target.slice(1)
          : `xl/${target}`;
}
