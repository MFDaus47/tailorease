/** Small drawing tools the patterns share. Everything is in millimetres. */

export type Area = { x: number; y: number; width: number; height: number };

export type Random = () => number;

/** The same seed always gives the same numbers, so a saved recipe redraws exactly. */
export function randomFrom(seed: number): Random {
    let state = (seed * 2654435761 + 1013904223) >>> 0;

    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

/** Smooth noise from 0 to 1. Neighbouring points get similar values. */
export function noiseFrom(seed: number): (x: number, y: number) => number {
    const at = (x: number, y: number) => {
        let value =
            Math.imul(x, 374761393) +
            Math.imul(y, 668265263) +
            Math.imul(seed + 7, 1274126177);
        value = Math.imul(value ^ (value >>> 13), 1103515245);

        return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
    };
    const ease = (t: number) => t * t * (3 - 2 * t);

    // Turned a little, so the grid the noise is made on does not line up with the edges of the shirt.
    return (alongX, alongY) => {
        const x = alongX * 0.829 - alongY * 0.559;
        const y = alongX * 0.559 + alongY * 0.829;
        const left = Math.floor(x);
        const top = Math.floor(y);
        const u = ease(x - left);
        const v = ease(y - top);
        const upper = at(left, top) * (1 - u) + at(left + 1, top) * u;
        const lower = at(left, top + 1) * (1 - u) + at(left + 1, top + 1) * u;

        return upper * (1 - v) + lower * v;
    };
}

export type Point = [number, number];

/**
 * Builds one SVG path out of many separate shapes. It turns every point about the centre of the piece,
 * and leaves out shapes that end up outside the piece, which keeps the print file small.
 */
export class Pen {
    private parts: string[] = [];

    private readonly cos: number;

    private readonly sin: number;

    constructor(
        private readonly area: Area,
        angle = 0,
    ) {
        this.cos = Math.cos((angle * Math.PI) / 180);
        this.sin = Math.sin((angle * Math.PI) / 180);
    }

    get path(): string {
        return this.parts.join('');
    }

    /** `commands` pairs a path letter with its points, for example ['C', [[x, y], [x, y], [x, y]]]. */
    shape(commands: [string, Point[]][], close = true, margin = 0): void {
        let left = Infinity;
        let top = Infinity;
        let right = -Infinity;
        let bottom = -Infinity;
        let text = '';

        for (const [letter, points] of commands) {
            text += letter;
            points.forEach((point, index) => {
                const [x, y] = this.turn(point);
                left = Math.min(left, x);
                right = Math.max(right, x);
                top = Math.min(top, y);
                bottom = Math.max(bottom, y);
                text += `${index ? ' ' : ''}${short(x)} ${short(y)}`;
            });
        }

        const { area } = this;

        if (
            right < area.x - margin ||
            bottom < area.y - margin ||
            left > area.x + area.width + margin ||
            top > area.y + area.height + margin
        ) {
            return;
        }

        this.parts.push(close ? `${text}Z` : text);
    }

    polygon(points: Point[]): void {
        const [first, ...rest] = clockwise(points);
        this.shape([
            ['M', [first]],
            ['L', rest],
        ]);
    }

    circle(x: number, y: number, radius: number): void {
        const [middleX, middleY] = this.turn([x, y]);
        const { area } = this;

        if (
            middleX + radius < area.x ||
            middleY + radius < area.y ||
            middleX - radius > area.x + area.width ||
            middleY - radius > area.y + area.height
        ) {
            return;
        }

        const r = short(radius);
        const across = short(radius * 2);
        this.parts.push(
            `M${short(middleX - radius)} ${short(middleY)}a${r} ${r} 0 0 1 ${across} 0a${r} ${r} 0 0 1 -${across} 0Z`,
        );
    }

    private turn([x, y]: Point): Point {
        const middleX = this.area.x + this.area.width / 2;
        const middleY = this.area.y + this.area.height / 2;
        const dx = x - middleX;
        const dy = y - middleY;

        return [
            middleX + dx * this.cos - dy * this.sin,
            middleY + dx * this.sin + dy * this.cos,
        ];
    }
}

/**
 * Points in clockwise order. Shapes that overlap in one path must all run the same way round, or the
 * overlap is cut out instead of filled.
 */
export function clockwise(points: Point[]): Point[] {
    const area = points.reduce((sum, [x, y], index) => {
        const [nextX, nextY] = points[(index + 1) % points.length];

        return sum + x * nextY - nextX * y;
    }, 0);

    return area < 0 ? [...points].reverse() : points;
}

/** A tenth of a millimetre is finer than the printer, and it halves the size of the file. */
function short(value: number): string {
    return String(Math.round(value * 10) / 10);
}

/** The area to fill before turning, so the corners of the piece are still covered afterwards. */
export function fieldFor(area: Area, angle: number): Area {
    if (!angle) {
        return area;
    }

    const turn = (Math.abs(angle) * Math.PI) / 180;
    const width =
        area.width * Math.abs(Math.cos(turn)) +
        area.height * Math.abs(Math.sin(turn));
    const height =
        area.width * Math.abs(Math.sin(turn)) +
        area.height * Math.abs(Math.cos(turn));

    return {
        x: area.x + (area.width - width) / 2,
        y: area.y + (area.height - height) / 2,
        width,
        height,
    };
}

export type LevelLine = { points: Point[]; loop: boolean };

/** Lines where `value` crosses `level`. With `closed`, a line that would run off the area is closed along its edge. */
export function levelLines(
    area: Area,
    step: number,
    value: (x: number, y: number) => number,
    level: number,
    closed: boolean,
): LevelLine[] {
    const pad = closed ? 1 : 0;
    const columns = Math.ceil(area.width / step) + 1 + pad * 2;
    const rows = Math.ceil(area.height / step) + 1 + pad * 2;
    const grid: number[] = [];

    for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
            const edge =
                closed &&
                (row === 0 ||
                    column === 0 ||
                    row === rows - 1 ||
                    column === columns - 1);

            // A low rim closes every loop, so a blob that runs off the piece can still be filled.
            grid.push(
                edge
                    ? level - 1
                    : value(
                          area.x + (column - pad) * step,
                          area.y + (row - pad) * step,
                      ),
            );
        }
    }

    const height = (column: number, row: number) =>
        grid[row * columns + column] - level;
    const next = new Map<string, { to: string; point: Point }[]>();
    const points = new Map<string, Point>();
    const cross = (ax: number, ay: number, bx: number, by: number): string => {
        const key =
            ax < bx || ay < by
                ? `${ax},${ay},${bx},${by}`
                : `${bx},${by},${ax},${ay}`;

        if (!points.has(key)) {
            const a = height(ax, ay);
            const share = a / (a - height(bx, by) || 1e-9);
            points.set(key, [
                area.x + (ax - pad + (bx - ax) * share) * step,
                area.y + (ay - pad + (by - ay) * share) * step,
            ]);
        }

        return key;
    };
    const join = (from: string, to: string) => {
        for (const [a, b] of [
            [from, to],
            [to, from],
        ]) {
            const list = next.get(a) ?? [];
            list.push({ to: b, point: points.get(b) as Point });
            next.set(a, list);
        }
    };

    for (let row = 0; row < rows - 1; row += 1) {
        for (let column = 0; column < columns - 1; column += 1) {
            const inside = [
                height(column, row) > 0,
                height(column + 1, row) > 0,
                height(column + 1, row + 1) > 0,
                height(column, row + 1) > 0,
            ];
            const cuts: string[] = [];

            if (inside[0] !== inside[1]) {
                cuts.push(cross(column, row, column + 1, row));
            }

            if (inside[1] !== inside[2]) {
                cuts.push(cross(column + 1, row, column + 1, row + 1));
            }

            if (inside[2] !== inside[3]) {
                cuts.push(cross(column, row + 1, column + 1, row + 1));
            }

            if (inside[3] !== inside[0]) {
                cuts.push(cross(column, row, column, row + 1));
            }

            for (let index = 0; index + 1 < cuts.length; index += 2) {
                join(cuts[index], cuts[index + 1]);
            }
        }
    }

    const used = new Set<string>();
    const lines: LevelLine[] = [];
    const walk = (start: string) => {
        const line: Point[] = [];
        const loop = next.get(start)?.length === 2;
        let here: string | undefined = start;

        while (here && !used.has(here)) {
            used.add(here);
            line.push(points.get(here) as Point);
            here = next.get(here)?.find((step) => !used.has(step.to))?.to;
        }

        if (line.length > 3) {
            lines.push({ points: line, loop });
        }
    };

    // Lines that end at the edge have to be walked from an end; the rest are loops.
    for (const [key, joins] of next) {
        if (joins.length === 1) {
            walk(key);
        }
    }

    for (const key of next.keys()) {
        walk(key);
    }

    return lines;
}

/** A smooth curve through the points, as path commands. */
export function smooth(points: Point[], closed: boolean): [string, Point[]][] {
    const count = points.length;
    const at = (index: number) =>
        closed
            ? points[(index + count) % count]
            : points[Math.min(count - 1, Math.max(0, index))];
    const curve: Point[] = [];

    for (let index = 0; index < (closed ? count : count - 1); index += 1) {
        const before = at(index - 1);
        const from = at(index);
        const to = at(index + 1);
        const after = at(index + 2);

        curve.push(
            [
                from[0] + (to[0] - before[0]) / 6,
                from[1] + (to[1] - before[1]) / 6,
            ],
            [
                to[0] - (after[0] - from[0]) / 6,
                to[1] - (after[1] - from[1]) / 6,
            ],
            to,
        );
    }

    return [
        ['M', [points[0]]],
        ['C', curve],
    ];
}
