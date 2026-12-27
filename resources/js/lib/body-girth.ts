type Point = { x: number; y: number; z: number };

const SLICES = 32;
const ARC_STEPS = 48;

/**
 * The distance round an ellipse, from its middle front out to `x`. Summed once into a table, because
 * the shirt asks for every corner of every triangle.
 */
function ellipseArc(
    halfWidth: number,
    halfDepth: number,
): (x: number) => number {
    const turn = Math.PI / 2 / ARC_STEPS;
    const lengths = [0];

    for (let step = 0; step < ARC_STEPS; step += 1) {
        const angle = (step + 0.5) * turn;
        lengths.push(
            lengths[step] +
                turn *
                    Math.hypot(
                        halfWidth * Math.cos(angle),
                        halfDepth * Math.sin(angle),
                    ),
        );
    }

    return (x) => {
        const at = Math.asin(Math.min(1, x / halfWidth)) / turn;
        const low = Math.min(ARC_STEPS - 1, Math.floor(at));

        // A point past the widest part belongs to a wider height next to this one. It goes straight on.
        return (
            lengths[low] +
            (lengths[low + 1] - lengths[low]) * (at - low) +
            Math.max(0, x - halfWidth)
        );
    };
}

/**
 * Turns a point on the shirt body into a position across its flat pattern piece, 0 to 1 from side to
 * side. The piece wraps round the body, so it is wider than the body looks from the front. Read
 * straight across, a 100 mm logo showed about 70 mm wide and a circle became an oval.
 *
 * The body is taken as an ellipse at every height, measured from its own points, so a narrow waist
 * reads less of the piece than a wide hem instead of squeezing it.
 */
export function bodyGirth(points: Point[]): (x: number, y: number) => number {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (const { x, y, z } of points) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
    }

    const centerX = (minX + maxX) / 2;
    const height = Math.max(maxY - minY, 1e-6);
    const sliceAt = (y: number) =>
        Math.min(1, Math.max(0, (y - minY) / height)) * (SLICES - 1);
    const slices = Array.from({ length: SLICES }, () => ({
        halfWidth: 0,
        front: -Infinity,
        back: Infinity,
    }));

    for (const { x, y, z } of points) {
        const at = sliceAt(y);

        // Each point counts for the slice on either side of it, so neighbours change smoothly.
        for (const slice of [slices[Math.floor(at)], slices[Math.ceil(at)]]) {
            slice.halfWidth = Math.max(slice.halfWidth, Math.abs(x - centerX));
            slice.front = Math.max(slice.front, z);
            slice.back = Math.min(slice.back, z);
        }
    }

    const halfWidest = Math.max((maxX - minX) / 2, 1e-6);
    const halfPiece = ellipseArc(halfWidest, (maxZ - minZ) / 2)(halfWidest);
    const measured = slices.flatMap(({ halfWidth, front, back }, index) =>
        halfWidth > 0
            ? [{ index, arc: ellipseArc(halfWidth, (front - back) / 2) }]
            : [],
    );
    // A coarse model can have heights with no points. Those mix the nearest measured heights.
    const nearest = Array.from({ length: SLICES }, (_, index) => {
        const below =
            measured.findLast((slice) => slice.index <= index) ?? measured[0];
        const above =
            measured.find((slice) => slice.index >= index) ?? measured.at(-1);

        return { below, above };
    });

    return (x, y) => {
        const at = sliceAt(y);
        const below = nearest[Math.floor(at)].below;
        const above = nearest[Math.ceil(at)].above;

        if (!below || !above) {
            return 0.5;
        }

        const offset = x - centerX;
        const mix =
            above.index === below.index
                ? 0
                : Math.min(
                      1,
                      Math.max(
                          0,
                          (at - below.index) / (above.index - below.index),
                      ),
                  );
        const start = below.arc(Math.abs(offset));
        const length = start + (above.arc(Math.abs(offset)) - start) * mix;

        return Math.min(
            1,
            Math.max(0, 0.5 + (Math.sign(offset) * length) / halfPiece / 2),
        );
    };
}
