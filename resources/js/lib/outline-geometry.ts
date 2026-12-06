export type Point = { x: number; y: number };

export type Bounds = { x: number; y: number; width: number; height: number };

/**
 * Turns a closed pattern outline (absolute M, L, C, Q and Z only, which is all the garment
 * templates use) into points. Returns [] for any other path, so callers can fall back.
 */
export function flattenPath(d: string, steps = 16): Point[] {
    const tokens = d.match(/[MLCQZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
    const points: Point[] = [];
    let index = 0;
    let command = '';
    let current: Point = { x: 0, y: 0 };

    const read = (): Point | null => {
        const x = Number(tokens[index]);
        const y = Number(tokens[index + 1]);

        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            return null;
        }

        index += 2;

        return { x, y };
    };

    while (index < tokens.length) {
        if (/^[A-Za-z]$/.test(tokens[index])) {
            command = tokens[index].toUpperCase();
            index += 1;

            if (command === 'Z') {
                continue;
            }
        }

        if (command === 'M' || command === 'L') {
            const point = read();

            if (!point) {
                return [];
            }

            points.push(point);
            current = point;
            command = 'L';
        } else if (command === 'Q' || command === 'C') {
            const control = command === 'C' ? [read(), read()] : [read()];
            const end = read();

            if (!end || control.some((point) => point === null)) {
                return [];
            }

            const [a, b] = control as Point[];

            for (let step = 1; step <= steps; step += 1) {
                const t = step / steps;
                const u = 1 - t;
                points.push(
                    command === 'C'
                        ? {
                              x:
                                  u ** 3 * current.x +
                                  3 * u * u * t * a.x +
                                  3 * u * t * t * b.x +
                                  t ** 3 * end.x,
                              y:
                                  u ** 3 * current.y +
                                  3 * u * u * t * a.y +
                                  3 * u * t * t * b.y +
                                  t ** 3 * end.y,
                          }
                        : {
                              x:
                                  u * u * current.x +
                                  2 * u * t * a.x +
                                  t * t * end.x,
                              y:
                                  u * u * current.y +
                                  2 * u * t * a.y +
                                  t * t * end.y,
                          },
                );
            }

            current = end;
        } else {
            return [];
        }
    }

    // A path that ends back on its start does not need the start twice.
    const first = points[0];
    const last = points[points.length - 1];

    if (
        points.length > 2 &&
        Math.abs(first.x - last.x) < 1e-6 &&
        Math.abs(first.y - last.y) < 1e-6
    ) {
        points.pop();
    }

    return points;
}

export function polygonBounds(points: Point[]): Bounds | null {
    if (points.length === 0) {
        return null;
    }

    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);

    return {
        x,
        y,
        width: Math.max(...xs) - x,
        height: Math.max(...ys) - y,
    };
}

/**
 * Pushes a closed outline out by `distance`, the way a print shop adds bleed: every edge moves
 * outward and corners stay sharp (a very sharp one is bevelled so it does not spike).
 */
export function offsetPolygon(points: Point[], distance: number): Point[] {
    const count = points.length;

    if (count < 3 || distance === 0) {
        return points;
    }

    let area = 0;

    for (let i = 0; i < count; i += 1) {
        const next = points[(i + 1) % count];
        area += points[i].x * next.y - next.x * points[i].y;
    }

    // Outward is the right-hand side for a positive area and the left-hand side otherwise.
    const side = area >= 0 ? 1 : -1;
    const normal = (from: Point, to: Point): Point => {
        const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;

        return {
            x: (side * (to.y - from.y)) / length,
            y: (-side * (to.x - from.x)) / length,
        };
    };
    const result: Point[] = [];

    for (let i = 0; i < count; i += 1) {
        const before = points[(i + count - 1) % count];
        const here = points[i];
        const after = points[(i + 1) % count];
        const a = normal(before, here);
        const b = normal(here, after);
        const dot = a.x * b.x + a.y * b.y;

        if (1 + dot < 0.15) {
            result.push(
                { x: here.x + a.x * distance, y: here.y + a.y * distance },
                { x: here.x + b.x * distance, y: here.y + b.y * distance },
            );
            continue;
        }

        const scale = distance / (1 + dot);
        result.push({
            x: here.x + (a.x + b.x) * scale,
            y: here.y + (a.y + b.y) * scale,
        });
    }

    return result;
}

export function pathFromPoints(points: Point[]): string {
    const round = (value: number) => Math.round(value * 100) / 100;

    return `${points
        .map(
            (point, index) =>
                `${index === 0 ? 'M' : 'L'} ${round(point.x)} ${round(point.y)}`,
        )
        .join(' ')} Z`;
}

/** The outline pushed out by `bleed` millimetres, as a path. Null when the outline cannot be read. */
export function bleedPath(outline: string, bleed: number): string | null {
    const points = flattenPath(outline);

    return points.length >= 3
        ? pathFromPoints(offsetPolygon(points, bleed))
        : null;
}
