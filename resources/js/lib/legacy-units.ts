import type { Panel } from '@/lib/garment-template';
import type { DesignElement } from '@/types/designer';

/** The designer print rectangle, in the older stage pixels. Panel art is mapped from here into each pattern. */
export const PRINT_ZONE = { x: 110, y: 80, width: 180, height: 220 };

/** A length on the pattern. Millimetre elements are already in that unit. */
export function lengthMm(
    element: DesignElement,
    panel: Panel,
    value: number,
    axis: 'x' | 'y' = 'y',
): number {
    if (element.units === 'mm') {
        return value;
    }

    const inner =
        axis === 'x'
            ? panel.widthMm - panel.safeMm * 2
            : panel.heightMm - panel.safeMm * 2;
    const zone = axis === 'x' ? PRINT_ZONE.width : PRINT_ZONE.height;

    return (value / zone) * inner;
}

export function elementBoxMm(
    element: DesignElement,
    panel: Panel,
): { x: number; y: number; width: number; height: number } {
    if (element.units === 'mm') {
        return {
            x: element.x,
            y: element.y,
            width: element.width,
            height: element.height,
        };
    }

    const innerW = panel.widthMm - panel.safeMm * 2;
    const innerH = panel.heightMm - panel.safeMm * 2;

    return {
        x:
            panel.safeMm +
            ((element.x - PRINT_ZONE.x) / PRINT_ZONE.width) * innerW,
        y:
            panel.safeMm +
            ((element.y - PRINT_ZONE.y) / PRINT_ZONE.height) * innerH,
        width: (element.width / PRINT_ZONE.width) * innerW,
        height: (element.height / PRINT_ZONE.height) * innerH,
    };
}
