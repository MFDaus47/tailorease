export type Point = [number, number];

/** Neighbours in clockwise order, starting to the right. Rows count downwards. */
const AROUND: Point[] = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
];

/**
 * The outline of the largest filled area of a mask, as a few corner points instead of thousands of
 * pixels. Points are pixel centres, so the shape stays just inside the area. Holes are ignored.
 */
export function maskOutline(
    mask: Uint8Array,
    width: number,
    height: number,
    tolerance = 0.8,
    maxPoints = 400,
): Point[] {
    const start = largestAreaStart(mask, width, height);

    if (start < 0) {
        return [];
    }

    const edge = walkEdge(mask, width, height, start);
    let allowed = tolerance;
    let outline = simplify(edge, allowed);

    while (outline.length > maxPoints) {
        allowed *= 1.5;
        outline = simplify(edge, allowed);
    }

    return outline.length >= 3 ? outline : [];
}

/** The mask without the pixels on its edge. */
export function shrinkMask(
    mask: Uint8Array,
    width: number,
    height: number,
): Uint8Array {
    return mask.map((_, index) => {
        const x = index % width;
        const y = (index - x) / width;
        const inside =
            x > 0 &&
            x < width - 1 &&
            y > 0 &&
            y < height - 1 &&
            mask[index] &&
            AROUND.every(([dx, dy]) => mask[index + dy * width + dx]);

        return inside ? 1 : 0;
    });
}

/** The first pixel, reading row by row, of the area with the most pixels. */
function largestAreaStart(
    mask: Uint8Array,
    width: number,
    height: number,
): number {
    const seen = new Uint8Array(mask.length);
    const stack: number[] = [];
    let best = -1;
    let bestSize = 0;

    for (let index = 0; index < mask.length; index += 1) {
        if (!mask[index] || seen[index]) {
            continue;
        }

        let size = 0;
        seen[index] = 1;
        stack.push(index);

        while (stack.length > 0) {
            const at = stack.pop()!;
            const x = at % width;
            const y = (at - x) / width;
            size += 1;

            for (const [dx, dy] of AROUND) {
                const nextX = x + dx;
                const nextY = y + dy;
                const next = nextY * width + nextX;

                if (
                    nextX >= 0 &&
                    nextX < width &&
                    nextY >= 0 &&
                    nextY < height &&
                    mask[next] &&
                    !seen[next]
                ) {
                    seen[next] = 1;
                    stack.push(next);
                }
            }
        }

        if (size > bestSize) {
            best = index;
            bestSize = size;
        }
    }

    return best;
}

/** Follows the edge clockwise, keeping the outside on the left (Moore neighbour tracing). */
function walkEdge(
    mask: Uint8Array,
    width: number,
    height: number,
    start: number,
): Point[] {
    const filled = (x: number, y: number) =>
        x >= 0 && x < width && y >= 0 && y < height && mask[y * width + x] > 0;
    const startX = start % width;
    const startY = (start - startX) / width;
    const edge: Point[] = [];
    let x = startX;
    let y = startY;
    // The start is the first pixel of its area, so what lies above it and to its left is outside.
    let from = 5;
    let firstMove = -1;

    for (let step = 0; step < mask.length * 2; step += 1) {
        let move = -1;

        for (let turn = 0; turn < 8; turn += 1) {
            const direction = (from + turn) % 8;
            const [dx, dy] = AROUND[direction];

            if (filled(x + dx, y + dy)) {
                move = direction;
                break;
            }
        }

        if (move < 0) {
            return [[x, y]];
        }

        if (x === startX && y === startY) {
            if (move === firstMove) {
                break;
            }

            if (firstMove < 0) {
                firstMove = move;
            }
        }

        edge.push([x, y]);
        x += AROUND[move][0];
        y += AROUND[move][1];
        from = (move + (move % 2 === 0 ? 7 : 6)) % 8;
    }

    return edge;
}

/** Drops every point that lies within `tolerance` of the line its neighbours make (Douglas-Peucker). */
function simplify(edge: Point[], tolerance: number): Point[] {
    if (edge.length < 4) {
        return edge;
    }

    const [startX, startY] = edge[0];
    let far = 0;
    let farDistance = 0;

    edge.forEach(([x, y], index) => {
        const distance = Math.hypot(x - startX, y - startY);

        if (distance > farDistance) {
            far = index;
            farDistance = distance;
        }
    });

    // A closed shape has no ends, so it is cut in two at the start and the point furthest from it.
    const closed = [...edge, edge[0]];
    const keep = new Uint8Array(closed.length);
    keep[0] = 1;
    keep[far] = 1;
    const spans: Point[] = [
        [0, far],
        [far, closed.length - 1],
    ];

    while (spans.length > 0) {
        const [first, last] = spans.pop()!;
        let worst = -1;
        let worstDistance = tolerance;

        for (let index = first + 1; index < last; index += 1) {
            const distance = distanceToLine(
                closed[index],
                closed[first],
                closed[last],
            );

            if (distance > worstDistance) {
                worst = index;
                worstDistance = distance;
            }
        }

        if (worst > 0) {
            keep[worst] = 1;
            spans.push([first, worst], [worst, last]);
        }
    }

    return edge.filter((_, index) => keep[index]);
}

function distanceToLine(
    [x, y]: Point,
    [ax, ay]: Point,
    [bx, by]: Point,
): number {
    const length = Math.hypot(bx - ax, by - ay);

    return length === 0
        ? Math.hypot(x - ax, y - ay)
        : Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length;
}
