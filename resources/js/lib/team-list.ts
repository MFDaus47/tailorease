/**
 * A team list: one row per player, each with a name, a number and a size.
 *
 * The list is where the quantities of its order line come from. The server counts them again from the list it
 * receives (App\Support\TeamList), so what is typed here is a convenience and never the last word.
 */

export type Player = { name: string; number: string; size: string };

export const MAX_PLAYERS = 300;
export const MAX_NAME = 30;

export const blankPlayer = (size = ''): Player => ({
    name: '',
    number: '',
    size,
});

export const isBlank = (player: Player): boolean =>
    player.name.trim() === '' && player.number.trim() === '';

/** The rows that are really players. An empty row at the bottom of the table is not a shirt. */
export const realPlayers = (players: Player[]): Player[] =>
    players
        .filter((player) => !isBlank(player))
        .map((player) => ({
            name: player.name.trim(),
            number: player.number.trim(),
            size: player.size,
        }));

export function countSizes(
    players: Player[],
    codes: readonly string[],
): Record<string, number> {
    const counts = Object.fromEntries(codes.map((code) => [code, 0]));

    for (const player of realPlayers(players)) {
        if (player.size in counts) {
            counts[player.size] += 1;
        }
    }

    return counts;
}

export type RowProblem = { row: number; message: string };

/** `blocking` stops the order. `warnings` may be on purpose, such as two players sharing a number. */
export function checkPlayers(
    players: Player[],
    codes: readonly string[],
): { blocking: RowProblem[]; warnings: RowProblem[] } {
    const blocking: RowProblem[] = [];
    const warnings: RowProblem[] = [];
    const firstWith = new Map<string, number>();

    players.forEach((player, row) => {
        if (isBlank(player)) {
            return;
        }

        const label = player.name.trim() || `Number ${player.number.trim()}`;

        if (!codes.includes(player.size)) {
            blocking.push({ row, message: `${label} needs a size.` });
        }

        const number = player.number.trim();

        if (number === '') {
            warnings.push({ row, message: `${label} has no number.` });
        } else if (!/^\d{1,3}$/.test(number)) {
            blocking.push({
                row,
                message: `${label} needs a number from 0 to 999.`,
            });
        } else if (firstWith.has(number)) {
            const other = players[firstWith.get(number) as number];
            warnings.push({
                row,
                message: `${label} has the same number as ${other.name.trim() || 'another player'} (${number}).`,
            });
        } else {
            firstWith.set(number, row);
        }

        if (player.name.trim() === '') {
            warnings.push({ row, message: `${label} has no name.` });
        }
    });

    return { blocking, warnings };
}

export const describePlayer = (player: Player): string =>
    [
        player.name || 'No name',
        player.number && `#${player.number}`,
        player.size,
    ]
        .filter(Boolean)
        .join(' ');

/**
 * What changed between two lists, in words. A player is followed by name, then by number, so one new name in
 * the middle of the list does not read as every row after it changing.
 */
export function comparePlayers(before: Player[], after: Player[]): string[] {
    const left = [...before];
    const take = (matches: (player: Player) => boolean) => {
        const at = left.findIndex(matches);

        return at < 0 ? null : left.splice(at, 1)[0];
    };
    const tests: Array<(a: Player) => (b: Player) => boolean> = [
        (a) => (b) =>
            a.name === b.name && a.number === b.number && a.size === b.size,
        (a) => (b) => a.name !== '' && a.name === b.name,
        (a) => (b) => a.number !== '' && a.number === b.number,
    ];
    const pairs = after.map((player) => ({
        player,
        was: null as Player | null,
    }));

    // The surest matches are taken first, for the whole list.
    for (const test of tests) {
        for (const pair of pairs) {
            pair.was ??= take(test(pair.player));
        }
    }

    return [
        ...pairs.flatMap(({ player, was }) => {
            if (was === null) {
                return [`Added ${describePlayer(player)}`];
            }

            return describePlayer(was) === describePlayer(player)
                ? []
                : [`${describePlayer(was)} → ${describePlayer(player)}`];
        }),
        ...left.map((player) => `Removed ${describePlayer(player)}`),
    ];
}

const SIZE_WORDS: Record<string, string> = {
    EXTRASMALL: 'XS',
    SMALL: 'S',
    MEDIUM: 'M',
    LARGE: 'L',
    EXTRALARGE: 'XL',
};

/** "2xl", "XXL" and " xxl " are one size. Returns the product's own code for it, or '' when it has none. */
export function matchSize(given: string, codes: readonly string[]): string {
    const key = (value: string) => {
        const plain = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
        const word = SIZE_WORDS[plain] ?? plain;

        return word.replace(/^(X{2,})(L|S)$/, (_, xs: string, end: string) => {
            return `${xs.length}X${end}`;
        });
    };

    const wanted = key(given);

    return wanted === '' ? '' : (codes.find((c) => key(c) === wanted) ?? '');
}

/** Column headings people use, in English and Malay. The most exact ones come first. */
const HEADINGS: Record<keyof Player, string[]> = {
    name: ['nameonshirt', 'nameonjersey', 'playername', 'name', 'nama'],
    number: [
        'jerseynumber',
        'shirtnumber',
        'jerseyno',
        'shirtno',
        'playernumber',
        'nomborjersi',
        'nojersi',
        'number',
        'nombor',
        'jersey',
        'jersi',
        'no',
    ],
    size: ['shirtsize', 'jerseysize', 'size', 'saiz'],
};

const headingKey = (cell: string) =>
    cell.toLowerCase().replace(/[^\p{L}]/gu, '');

type Columns = Record<keyof Player, number>;

function columnsFrom(row: string[]): Columns | null {
    const cells = row.map(headingKey);
    const find = (names: string[]) =>
        names.reduce(
            (found, name) => (found >= 0 ? found : cells.indexOf(name)),
            -1,
        );
    const columns = {
        name: find(HEADINGS.name),
        number: find(HEADINGS.number),
        size: find(HEADINGS.size),
    };
    const known = Object.values(columns).filter((index) => index >= 0);

    return known.length >= 2 ? columns : null;
}

export type ParsedList = {
    players: Player[];
    /** What was changed or left out on the way in, for the person to check. */
    notes: string[];
};

/**
 * Rows of a spreadsheet or of pasted text as players. A heading row says which column is which and may have a
 * title above it. Without one, the columns are name, number, size.
 */
export function playersFromRows(
    rows: string[][],
    codes: readonly string[],
): ParsedList {
    const notes: string[] = [];
    const headingAt = rows
        .slice(0, 15)
        .findIndex((row) => columnsFrom(row) !== null);
    const columns = (headingAt >= 0 && columnsFrom(rows[headingAt])) || {
        name: 0,
        number: 1,
        size: 2,
    };
    const cell = (row: string[], index: number) =>
        index >= 0 ? (row[index] ?? '').replace(/\s+/g, ' ').trim() : '';
    let players: Player[] = [];

    for (const row of rows.slice(headingAt + 1)) {
        const name = cell(row, columns.name);
        const number = cell(row, columns.number)
            .replace(/^#/, '')
            // Excel can hand a whole number back as 7.0.
            .replace(/^(\d+)\.0+$/, '$1');
        const size = cell(row, columns.size);

        if (name === '' && number === '') {
            continue;
        }

        const matched = matchSize(size, codes);
        const label = name || `Number ${number}`;

        if (size !== '' && matched === '') {
            notes.push(`${label}: size "${size}" is not offered. Choose one.`);
        }

        if (name.length > MAX_NAME) {
            notes.push(`${label}: the name was cut to ${MAX_NAME} letters.`);
        }

        players.push({
            name: name.slice(0, MAX_NAME).trim(),
            number,
            size: matched,
        });
    }

    if (players.length > MAX_PLAYERS) {
        notes.push(
            `Only the first ${MAX_PLAYERS} players were kept. Send the rest as a second order.`,
        );
        players = players.slice(0, MAX_PLAYERS);
    }

    return { players, notes };
}

/** Text copied out of Excel (tabs), a CSV file (commas or semicolons), or typed in a chat, as rows. */
export function rowsFromText(text: string): string[][] {
    const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
    const filled = lines.filter((line) => line.trim() !== '');
    const mark = ['\t', ';', ','].find((candidate) =>
        filled.some((line) => line.includes(candidate)),
    );

    return filled.map((line) =>
        mark ? splitQuoted(line, mark) : splitSpoken(line),
    );
}

function splitQuoted(line: string, mark: string): string[] {
    const cells: string[] = [];
    let cell = '';
    let quoted = false;

    for (let index = 0; index < line.length; index += 1) {
        const char = line[index];

        if (char === '"') {
            if (quoted && line[index + 1] === '"') {
                cell += '"';
                index += 1;
            } else {
                quoted = !quoted;
            }
        } else if (char === mark && !quoted) {
            cells.push(cell);
            cell = '';
        } else {
            cell += char;
        }
    }

    return [...cells, cell];
}

/** "1. Ahmad Faiz 10 L", the way a list is written in WhatsApp. */
function splitSpoken(line: string): string[] {
    const plain = line.trim().replace(/^\d+[.)]\s+/, '');
    const match = plain.match(
        /^(.*?)[\s-]+#?(\d{1,3})(?:[\s-]+([A-Za-z0-9]{1,6}))?$/,
    );

    return match ? [match[1], match[2], match[3] ?? ''] : [plain];
}
