import {
    clockwise,
    fieldFor,
    levelLines,
    noiseFrom,
    Pen,
    randomFrom,
    smooth,
} from './geometry';
import type { Area, Point, Random } from './geometry';
import type { PatternId } from './recipe';

/** One ink of a pattern: many shapes in a single path, all painted the same colour. */
export type Ink = {
    path: string;
    /** 0 is the pattern colour, 1 the second colour. */
    tone: 0 | 1;
    /** How much of that colour shows over the cloth, 0 to 1. */
    level: number;
    /** Set for patterns made of lines: the line's thickness in millimetres. */
    stroke?: number;
    /** Set when loops inside other loops are holes, not more of the same shape. */
    holes?: boolean;
};

type Draw = {
    /** What has to be covered, before the pattern is turned. */
    field: Area;
    /** The piece itself with its bleed. */
    area: Area;
    angle: number;
    size: number;
    random: Random;
    seed: number;
    pen: () => Pen;
};

const DRAWN: Record<PatternId, (draw: Draw) => Ink[]> = {
    flames,
    leaves,
    maze,
    brush,
    halftone,
    shards,
    speed,
    contour,
    camo,
    hex,
    petals,
    plain,
};

/** The shapes of a pattern over an area. Colours and fades come later, so recolouring never redraws. */
export function drawPattern(
    pattern: PatternId,
    area: Area,
    options: { scale: number; angle: number; seed: number },
): Ink[] {
    const { scale, angle, seed } = options;

    return DRAWN[pattern]({
        area,
        angle,
        field: fieldFor(area, angle),
        size: scale,
        seed,
        random: randomFrom(seed),
        pen: () => new Pen(area, angle),
    }).filter((ink) => ink.path !== '');
}

/** Calls `place` once per cell of a grid, at a random spot inside the cell. */
function scatter(
    field: Area,
    gap: number,
    random: Random,
    place: (x: number, y: number) => void,
    margin = gap,
): void {
    for (
        let y = field.y - margin;
        y < field.y + field.height + margin;
        y += gap
    ) {
        for (
            let x = field.x - margin;
            x < field.x + field.width + margin;
            x += gap
        ) {
            place(x + random() * gap, y + random() * gap);
        }
    }
}

/** Hooked tongues that sweep sideways, then rise, from shared roots. Each has a bright rim on its outer edge. */
function flames({ field, size, random, pen }: Draw): Ink[] {
    const body = pen();
    const rim = pen();
    const rowGap = 128 * size;
    const rootGap = 205 * size;
    const steps = 12;

    const lick = (
        startX: number,
        startY: number,
        length: number,
        width: number,
        heading: number,
        rise: number,
    ) => {
        const outer: Point[] = [];
        const inner: Point[] = [];
        const edge: Point[] = [];
        let x = startX;
        let y = startY;

        for (let step = 0; step <= steps; step += 1) {
            const along = step / steps;
            // Turns upwards over the first two thirds, then the tip hooks back the other way.
            const turn =
                heading -
                rise * Math.min(1, along / 0.66) +
                0.75 * Math.max(0, along - 0.66) * 3;
            const swell =
                along < 0.34
                    ? Math.sin((along / 0.34) * (Math.PI / 2)) ** 1.3
                    : Math.cos(((along - 0.34) / 0.66) * (Math.PI / 2)) ** 1.15;
            const half = (width / 2) * swell;
            const sideX = Math.sin(turn);
            const sideY = -Math.cos(turn);

            outer.push([x + sideX * half, y + sideY * half]);
            inner.unshift([x - sideX * half, y - sideY * half]);
            edge.unshift([x + sideX * half * 0.62, y + sideY * half * 0.62]);
            x += (Math.cos(turn) * length) / steps;
            y += (Math.sin(turn) * length) / steps;
        }

        body.shape(smooth(clockwise([...outer, ...inner.slice(1, -1)]), true));
        rim.shape(smooth(clockwise([...outer, ...edge.slice(1, -1)]), true));
    };

    for (
        let row = 0, y = field.y;
        y < field.y + field.height + rowGap * 2.4;
        row += 1, y += rowGap
    ) {
        for (
            let x = field.x - rootGap * 1.5 + (row % 2) * rootGap * 0.5;
            x < field.x + field.width + rootGap * 0.5;
            x += rootGap
        ) {
            const rootX = x + (random() - 0.5) * rootGap * 0.5;
            const rootY = y + (random() - 0.5) * rowGap * 0.5;

            for (let index = 0; index < 4; index += 1) {
                const length =
                    [290, 235, 175, 120][index] * size * (0.8 + random() * 0.4);

                lick(
                    rootX + index * 38 * size,
                    rootY + index * 13 * size,
                    length,
                    length * (0.15 + random() * 0.07),
                    0.15 - random() * 0.35,
                    1.35 + random() * 0.45,
                );
            }
        }
    }

    return [
        { path: body.path, tone: 0, level: 1 },
        { path: rim.path, tone: 1, level: 1 },
    ];
}

/** Notched leaves, curling tendrils, drops and seed heads that follow one slow current. */
function leaves({ field, size, random, seed, pen }: Draw): Ink[] {
    const main = pen();
    const second = pen();
    const noise = noiseFrom(seed);

    const leaf = (
        target: Pen,
        x: number,
        y: number,
        length: number,
        turn: number,
    ) => {
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        const at = (along: number, side: number): Point => {
            // The rib bends gently, so no leaf is straight.
            const bend = Math.sin(along * Math.PI) * length * 0.09;
            const px = (along - 0.5) * length;
            const py = side + bend;

            return [x + px * cos - py * sin, y + px * sin + py * cos];
        };
        const width = length * 0.19;
        const teeth = 6;

        for (const side of [-1, 1]) {
            const outer: Point[] = [];

            for (let tooth = 0; tooth < teeth; tooth += 1) {
                const from = 0.1 + (tooth / teeth) * 0.86;
                const to = 0.1 + ((tooth + 1) / teeth) * 0.86;
                const swell = (t: number) =>
                    side *
                    width *
                    Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)) ** 0.8;

                outer.push(
                    at(from + (to - from) * 0.55, swell(from) * 1.05),
                    at(to, swell(to) * 1.12),
                    at(to - 0.035, swell(to) * 0.62),
                );
            }

            const rib = side * length * 0.011;
            target.polygon([
                at(0.06, rib),
                ...outer,
                at(1.04, 0),
                at(0.55, rib),
            ]);
        }

        target.polygon([
            at(-0.12, -length * 0.008),
            at(0.08, 0),
            at(-0.12, length * 0.012),
        ]);
    };

    const curl = (
        target: Pen,
        x: number,
        y: number,
        radius: number,
        turn: number,
        way: number,
    ) => {
        const outer: Point[] = [];
        const inner: Point[] = [];

        for (let step = 0; step <= 22; step += 1) {
            const t = step / 22;
            const angle = turn + way * t * Math.PI * 2.6;
            const from = radius * (1.25 - t);
            const thick =
                radius *
                    0.13 *
                    Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.02)) +
                radius * 0.05 * t;
            outer.push([
                x + Math.cos(angle) * (from + thick),
                y + Math.sin(angle) * (from + thick),
            ]);
            inner.unshift([
                x + Math.cos(angle) * (from - thick),
                y + Math.sin(angle) * (from - thick),
            ]);
        }

        target.shape(smooth(clockwise([...outer, ...inner]), true));
    };

    const seedHead = (
        target: Pen,
        x: number,
        y: number,
        radius: number,
        turn: number,
    ) => {
        for (let ray = 0; ray < 9; ray += 1) {
            const angle = turn + (ray / 9) * Math.PI * 2;
            const dot = radius * 0.17;
            target.circle(
                x + Math.cos(angle) * radius,
                y + Math.sin(angle) * radius,
                dot,
            );
        }

        for (let ray = 0; ray < 6; ray += 1) {
            const angle = turn + (ray / 6) * Math.PI * 2;
            target.circle(
                x + Math.cos(angle) * radius * 0.55,
                y + Math.sin(angle) * radius * 0.55,
                radius * 0.14,
            );
        }

        target.circle(x, y, radius * 0.24);
    };

    const drop = (
        target: Pen,
        x: number,
        y: number,
        length: number,
        turn: number,
    ) => {
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        const at = (px: number, py: number): Point => [
            x + px * cos - py * sin,
            y + px * sin + py * cos,
        ];
        target.shape([
            ['M', [at(-length / 2, 0)]],
            [
                'C',
                [
                    at(0, -length * 0.1),
                    at(length * 0.5, -length * 0.36),
                    at(length * 0.5, 0),
                ],
            ],
            [
                'C',
                [
                    at(length * 0.5, length * 0.36),
                    at(0, length * 0.1),
                    at(-length / 2, 0),
                ],
            ],
        ]);
    };

    let index = 0;
    scatter(field, 62 * size, random, (x, y) => {
        const turn =
            -Math.PI / 2 +
            (noise(x / (260 * size), y / (260 * size)) - 0.5) * 4.2;
        const target = random() < 0.3 ? second : main;
        const kind = (index * 7 + Math.floor(random() * 3)) % 10;
        index += 1;

        if (kind < 5) {
            leaf(
                target,
                x,
                y,
                (82 + random() * 48) * size,
                turn + (random() - 0.5) * 0.5,
            );
        } else if (kind < 7) {
            curl(
                target,
                x,
                y,
                (17 + random() * 9) * size,
                turn,
                random() < 0.5 ? 1 : -1,
            );
        } else if (kind < 8) {
            seedHead(target, x, y, (17 + random() * 6) * size, turn);
        } else {
            drop(target, x, y, (30 + random() * 16) * size, turn);
            drop(
                target,
                x + 17 * size,
                y + 13 * size,
                (20 + random() * 8) * size,
                turn + 0.25,
            );
        }
    });

    return [
        { path: main.path, tone: 0, level: 1 },
        { path: second.path, tone: 1, level: 1 },
    ];
}

/** Uneven triangles, each filled with nested stripes, so the lines keep changing direction. */
function maze({ field, size, random, pen }: Draw): Ink[] {
    const main = pen();
    const second = pen();
    const cell = 96 * size;
    const line = 6.4 * size;
    const columns = Math.ceil(field.width / cell) + 3;
    const rows = Math.ceil(field.height / cell) + 3;
    const corner: Point[][] = [];

    for (let row = 0; row < rows; row += 1) {
        corner.push([]);

        for (let column = 0; column < columns; column += 1) {
            corner[row].push([
                field.x + (column - 1 + (random() - 0.5) * 0.62) * cell,
                field.y + (row - 1 + (random() - 0.5) * 0.62) * cell,
            ]);
        }
    }

    const nest = (a: Point, b: Point, c: Point) => {
        const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const bc = Math.hypot(c[0] - b[0], c[1] - b[1]);
        const ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
        const around = ab + bc + ca;
        const centre: Point = [
            (a[0] * bc + b[0] * ca + c[0] * ab) / around,
            (a[1] * bc + b[1] * ca + c[1] * ab) / around,
        ];
        const reach =
            Math.abs(
                (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]),
            ) / around;
        const target = random() < 0.22 ? second : main;
        // Leaving one side open turns a closed triangle into a chevron.
        const open = random() < 0.88;
        const turned = Math.floor(random() * 3);
        const corners = [a, b, c, a, b].slice(turned, turned + 3);
        const inset = (depth: number) =>
            corners.map((point): Point => {
                const share = Math.max(0, 1 - depth / reach);

                return [
                    centre[0] + (point[0] - centre[0]) * share,
                    centre[1] + (point[1] - centre[1]) * share,
                ];
            });

        for (let depth = line * 0.5; depth < reach; depth += line * 2) {
            const outer = inset(depth);
            const inner = inset(Math.min(reach, depth + line));

            if (open) {
                target.polygon([
                    outer[0],
                    outer[1],
                    outer[2],
                    inner[2],
                    inner[1],
                    inner[0],
                ]);
            } else {
                for (let side = 0; side < 3; side += 1) {
                    const to = (side + 1) % 3;
                    target.polygon([
                        outer[side],
                        outer[to],
                        inner[to],
                        inner[side],
                    ]);
                }
            }
        }
    };

    for (let row = 0; row < rows - 1; row += 1) {
        for (let column = 0; column < columns - 1; column += 1) {
            const a = corner[row][column];
            const b = corner[row][column + 1];
            const c = corner[row + 1][column + 1];
            const d = corner[row + 1][column];

            if (random() < 0.5) {
                nest(a, b, c);
                nest(a, c, d);
            } else {
                nest(a, b, d);
                nest(b, c, d);
            }
        }
    }

    return [
        { path: main.path, tone: 0, level: 1 },
        { path: second.path, tone: 1, level: 1 },
    ];
}

/** Torn dabs of paint that swirl round one another. */
function brush({ field, size, random, seed, pen }: Draw): Ink[] {
    const main = pen();
    const second = pen();
    const flow = noiseFrom(seed);
    const crowd = noiseFrom(seed + 31);

    scatter(field, 15.5 * size, random, (x, y) => {
        const dense = crowd(x / (70 * size), y / (70 * size));

        if (random() > 0.35 + dense) {
            return;
        }

        const turn = flow(x / (150 * size), y / (150 * size)) * Math.PI * 3.2;
        const length = (9 + random() ** 2 * 42) * size * (0.6 + dense * 0.8);
        const width = length * (0.13 + random() * 0.2);
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        const upper: Point[] = [];
        const lower: Point[] = [];
        const bend = (random() - 0.5) * length * 0.35;

        for (let step = 0; step <= 5; step += 1) {
            const along = step / 5;
            const swell = Math.sin(Math.PI * (0.06 + along * 0.88));
            const lift = Math.sin(Math.PI * along) * bend;
            const px = (along - 0.5) * length;
            const top = lift - width * swell * (0.45 + random() * 0.75);
            const bottom = lift + width * swell * (0.45 + random() * 0.75);
            upper.push([x + px * cos - top * sin, y + px * sin + top * cos]);
            lower.unshift([
                x + px * cos - bottom * sin,
                y + px * sin + bottom * cos,
            ]);
        }

        (random() < 0.24 ? second : main).polygon([...upper, ...lower]);
    });

    return [
        { path: main.path, tone: 0, level: 1 },
        { path: second.path, tone: 1, level: 1 },
    ];
}

/** Two sets of dots, side by side on a slanted grid, that swell and shrink in soft waves. */
function halftone({ field, size, seed, pen }: Draw): Ink[] {
    const inks = [pen(), pen()];
    const waves = [noiseFrom(seed), noiseFrom(seed + 40)];
    const gap = 15 * size;

    for (
        let row = 0, y = field.y - gap;
        y < field.y + field.height + gap;
        row += 1, y += gap / 2
    ) {
        const set = row % 2;

        for (
            let x = field.x - gap + (set * gap) / 2;
            x < field.x + field.width + gap;
            x += gap
        ) {
            const wave = waves[set](x / (120 * size), y / (120 * size));
            const radius =
                gap * (set ? 0.46 : 0.6) * Math.min(1, wave * 1.75 - 0.5);

            if (radius > 0.7) {
                inks[set].circle(x, y, radius);
            }
        }
    }

    return [
        { path: inks[0].path, tone: 0, level: 1 },
        { path: inks[1].path, tone: 1, level: 1 },
    ];
}

/** Cut-glass triangles in several strengths of the same colour. */
function shards({ field, size, random, pen }: Draw): Ink[] {
    const steps = [0.18, 0.4, 0.66, 1];
    const mains = steps.map(() => pen());
    const seconds = steps.map(() => pen());
    const cell = 82 * size;
    const columns = Math.ceil(field.width / cell) + 3;
    const rows = Math.ceil(field.height / cell) + 3;
    const corner: Point[][] = [];

    for (let row = 0; row < rows; row += 1) {
        corner.push([]);

        for (let column = 0; column < columns; column += 1) {
            corner[row].push([
                field.x +
                    (column - 1 + (row % 2) * 0.5 + (random() - 0.5) * 0.7) *
                        cell,
                field.y + (row - 1 + (random() - 0.5) * 0.7) * cell,
            ]);
        }
    }

    const face = (points: Point[]) => {
        const pick = Math.floor(random() * 5);

        if (pick < 4) {
            (random() < 0.2 ? seconds : mains)[pick].polygon(points);
        }
    };

    for (let row = 0; row < rows - 1; row += 1) {
        for (let column = 0; column < columns - 1; column += 1) {
            const a = corner[row][column];
            const b = corner[row][column + 1];
            const c = corner[row + 1][column + 1];
            const d = corner[row + 1][column];

            if (row % 2) {
                face([a, b, c]);
                face([a, c, d]);
            } else {
                face([a, b, d]);
                face([b, c, d]);
            }
        }
    }

    return steps.flatMap((level, index) => [
        { path: mains[index].path, tone: 0 as const, level },
        { path: seconds[index].path, tone: 1 as const, level },
    ]);
}

/** Slanted slashes that taper off, as if the shirt were moving. */
function speed({ field, size, random, pen }: Draw): Ink[] {
    const main = pen();
    const second = pen();
    const faint = pen();
    const slant = 0.62;

    let y = field.y - 60 * size;

    while (y < field.y + field.height + 300 * size) {
        const thick = (3 + random() ** 2 * 20) * size;
        let x = field.x - random() * 200 * size;

        while (x < field.x + field.width + 100 * size) {
            const length = (70 + random() * 210) * size;
            const rise = length * slant;
            const target =
                random() < 0.2 ? second : random() < 0.4 ? faint : main;
            const cut = thick * 1.4;

            target.polygon([
                [x, y],
                [x + length, y - rise],
                [x + length + cut * 0.4, y - rise + thick * 0.25],
                [x + cut, y + thick],
            ]);
            x += length + (25 + random() * 120) * size;
        }

        y += thick + (5 + random() * 13) * size;
    }

    return [
        { path: faint.path, tone: 0, level: 0.42 },
        { path: main.path, tone: 0, level: 1 },
        { path: second.path, tone: 1, level: 1 },
    ];
}

/** Height lines, like a walking map. */
function contour({ area, angle, size, seed }: Draw): Ink[] {
    const noise = noiseFrom(seed);
    const turn = (angle * Math.PI) / 180;
    const across = 190 * size;
    // The hills are turned rather than the lines, so the lines are only ever cut at the edge of the piece.
    const hills = (x: number, y: number) => {
        const u = (x * Math.cos(turn) + y * Math.sin(turn)) / across;
        const v = (y * Math.cos(turn) - x * Math.sin(turn)) / across;

        return noise(u, v * 1.35) + noise(u * 2.1 + 9, v * 2.4) * 0.28;
    };
    const thin = new Pen(area);
    const thick = new Pen(area);

    for (let index = 1; index < 19; index += 1) {
        const level = (index / 19) * 1.28;
        const target = index % 4 === 0 ? thick : thin;

        for (const line of levelLines(
            area,
            11 * Math.sqrt(size),
            hills,
            level,
            false,
        )) {
            target.shape(smooth(line.points, line.loop), line.loop);
        }
    }

    return [
        { path: thin.path, tone: 0, level: 1, stroke: 1.9 * size },
        { path: thick.path, tone: 1, level: 1, stroke: 3.6 * size },
    ];
}

/** Two sizes of soft-edged patches. */
function camo({ area, angle, size, seed }: Draw): Ink[] {
    const turn = (angle * Math.PI) / 180;
    const patches = (offset: number, across: number, level: number) => {
        const noise = noiseFrom(seed + offset);
        const pen = new Pen(area);
        const value = (x: number, y: number) => {
            const u =
                (x * Math.cos(turn) + y * Math.sin(turn)) / (across * 1.5);
            const v = (y * Math.cos(turn) - x * Math.sin(turn)) / across;

            return noise(u, v) + (noise(u * 2.7 + 5, v * 2.7) - 0.5) * 0.42;
        };

        // The rim that closes the patches is kept outside the piece, so its straight edge is never seen.
        const step = 9 * Math.sqrt(size);
        const wide = {
            x: area.x - step,
            y: area.y - step,
            width: area.width + step * 2,
            height: area.height + step * 2,
        };

        for (const loop of levelLines(wide, step, value, level, true)) {
            pen.shape(smooth(loop.points, true));
        }

        return pen.path;
    };

    return [
        { path: patches(3, 78 * size, 0.6), tone: 0, level: 0.5, holes: true },
        { path: patches(11, 66 * size, 0.63), tone: 0, level: 1, holes: true },
        { path: patches(23, 52 * size, 0.72), tone: 1, level: 1, holes: true },
    ];
}

/** A honeycomb whose cells grow and shrink. */
function hex({ field, size, random, seed, pen }: Draw): Ink[] {
    const main = pen();
    const second = pen();
    const faint = pen();
    const noise = noiseFrom(seed);
    const radius = 17 * size;
    const wide = radius * Math.sqrt(3);

    for (
        let row = 0, y = field.y - radius;
        y < field.y + field.height + radius * 2;
        row += 1, y += radius * 1.5
    ) {
        for (
            let x = field.x - wide + (row % 2) * wide * 0.5;
            x < field.x + field.width + wide;
            x += wide
        ) {
            const fill = noise(x / (120 * size), y / (120 * size));
            const reach = radius * Math.min(0.93, 0.3 + fill * 0.95);
            const target =
                random() < 0.12 ? second : fill < 0.42 ? faint : main;

            target.polygon(
                Array.from({ length: 6 }, (_, side): Point => {
                    const angle = (side / 6) * Math.PI * 2 + Math.PI / 6;

                    return [
                        x + Math.cos(angle) * reach,
                        y + Math.sin(angle) * reach,
                    ];
                }),
            );
        }
    }

    return [
        { path: faint.path, tone: 0, level: 0.45 },
        { path: main.path, tone: 0, level: 1 },
        { path: second.path, tone: 1, level: 1 },
    ];
}

/** Four petals round a small diamond, repeated edge to edge like a stamped cloth. */
function petals({ field, size, pen }: Draw): Ink[] {
    const main = pen();
    const second = pen();
    const cell = 104 * size;
    const half = cell / 2;

    for (
        let row = 0, y = field.y - cell;
        y < field.y + field.height + cell;
        row += 1, y += half
    ) {
        for (
            let x = field.x - cell + (row % 2) * half;
            x < field.x + field.width + cell;
            x += cell
        ) {
            for (let side = 0; side < 4; side += 1) {
                const angle = (side / 4) * Math.PI * 2 + Math.PI / 4;
                const cos = Math.cos(angle);
                const sin = Math.sin(angle);
                const at = (px: number, py: number): Point => [
                    x + px * cos - py * sin,
                    y + px * sin + py * cos,
                ];
                const from = half * 0.1;
                const to = half * 0.66;
                const wide = half * 0.13;

                for (const way of [-1, 1]) {
                    main.shape([
                        ['M', [at(from, way * 0.6 * size)]],
                        [
                            'C',
                            [
                                at(from + wide * 0.4, way * wide * 1.5),
                                at(to - wide * 0.4, way * wide * 1.5),
                                at(to, way * 0.6 * size),
                            ],
                        ],
                    ]);
                }
            }

            const dot = half * 0.13;
            second.polygon([
                [x, y - dot],
                [x + dot, y],
                [x, y + dot],
                [x - dot, y],
            ]);
            second.circle(x + half, y, half * 0.09);
        }
    }

    return [
        { path: main.path, tone: 0, level: 1 },
        { path: second.path, tone: 1, level: 1 },
    ];
}

/** Colour only. With a fade or a blend it becomes an ombre. */
function plain({ area }: Draw): Ink[] {
    const { x, y, width, height } = area;

    return [
        {
            path: `M${x} ${y}H${x + width}V${y + height}H${x}Z`,
            tone: 0,
            level: 1,
        },
    ];
}
