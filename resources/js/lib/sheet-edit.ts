export type HalfId = 'front' | 'back';

export type Placement = {
    panX: number;
    panY: number;
    scale: number;
};

export const REST_PLACEMENT: Placement = { panX: 0, panY: 0, scale: 1 };

/** A nudge stored in atlas units. (x, y) is the fixed curve point. (dx, dy) slides the picture under it. */
export type CurvePush = {
    half: HalfId;
    x: number;
    y: number;
    dx: number;
    dy: number;
};

export type SheetEdit = {
    crop: boolean;
    front: Placement;
    back: Placement;
    pushes: CurvePush[];
};

export const REST_EDIT: SheetEdit = {
    crop: true,
    front: REST_PLACEMENT,
    back: REST_PLACEMENT,
    pushes: [],
};

function placement(value: unknown): Placement {
    const source = (value ?? {}) as Partial<Placement>;
    const scale = Number(source.scale);

    return {
        panX: Number.isFinite(Number(source.panX)) ? Number(source.panX) : 0,
        panY: Number.isFinite(Number(source.panY)) ? Number(source.panY) : 0,
        scale: Number.isFinite(scale) && scale > 0 ? scale : 1,
    };
}

function push(value: unknown): CurvePush | null {
    const source = (value ?? {}) as Partial<CurvePush>;
    const half =
        source.half === 'back'
            ? 'back'
            : source.half === 'front'
              ? 'front'
              : null;
    const x = Number(source.x);
    const y = Number(source.y);
    const dx = Number(source.dx);
    const dy = Number(source.dy);

    if (
        !half ||
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        !Number.isFinite(dx) ||
        !Number.isFinite(dy)
    ) {
        return null;
    }

    return { half, x, y, dx, dy };
}

export function normalizeEdit(value: unknown): SheetEdit {
    const source = (value ?? {}) as Partial<SheetEdit>;

    return {
        crop: source.crop !== false,
        front: placement(source.front),
        back: placement(source.back),
        pushes: Array.isArray(source.pushes)
            ? source.pushes
                  .map(push)
                  .filter((item): item is CurvePush => item !== null)
            : [],
    };
}
