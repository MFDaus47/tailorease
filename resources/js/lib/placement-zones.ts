import { layoutText } from '@/lib/element-render';
import type { Panel } from '@/lib/garment-template';
import type { DesignElement, LineElement, TextElement } from '@/types/designer';

/**
 * Where things normally go on a pattern piece. Fractions are of the piece's own size,
 * so the same zone lands in the right place on a t-shirt, a polo, or a jersey.
 * On the front, "left" is the wearer's left, which is the right-hand side of the piece.
 */
export type PlacementZone = {
    id: string;
    label: string;
    x: number;
    y: number;
    width: number;
    height: number;
};

type Fraction = {
    id: string;
    label: string;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
};

const FRONT: Fraction[] = [
    {
        id: 'left-chest',
        label: 'Left chest',
        x0: 0.56,
        y0: 0.17,
        x1: 0.8,
        y1: 0.3,
    },
    {
        id: 'right-chest',
        label: 'Right chest',
        x0: 0.2,
        y0: 0.17,
        x1: 0.44,
        y1: 0.3,
    },
    {
        id: 'center-chest',
        label: 'Center chest',
        x0: 0.27,
        y0: 0.17,
        x1: 0.73,
        y1: 0.5,
    },
    {
        id: 'full-front',
        label: 'Full front',
        x0: 0.12,
        y0: 0.14,
        x1: 0.88,
        y1: 0.8,
    },
    {
        id: 'lower-front',
        label: 'Lower front',
        x0: 0.25,
        y0: 0.62,
        x1: 0.75,
        y1: 0.88,
    },
];

const BACK: Fraction[] = [
    {
        id: 'upper-back',
        label: 'Upper back',
        x0: 0.3,
        y0: 0.08,
        x1: 0.7,
        y1: 0.18,
    },
    {
        id: 'center-back',
        label: 'Center back',
        x0: 0.22,
        y0: 0.15,
        x1: 0.78,
        y1: 0.55,
    },
    {
        id: 'full-back',
        label: 'Full back',
        x0: 0.12,
        y0: 0.12,
        x1: 0.88,
        y1: 0.8,
    },
    {
        id: 'lower-back',
        label: 'Lower back',
        x0: 0.25,
        y0: 0.62,
        x1: 0.75,
        y1: 0.88,
    },
];

const SLEEVE: Fraction[] = [
    {
        id: 'sleeve-badge',
        label: 'Sleeve badge',
        x0: 0.36,
        y0: 0.36,
        x1: 0.64,
        y1: 0.72,
    },
    {
        id: 'cuff-band',
        label: 'Cuff band',
        x0: 0.22,
        y0: 0.72,
        x1: 0.78,
        y1: 0.92,
    },
    {
        id: 'full-sleeve',
        label: 'Full sleeve',
        x0: 0.2,
        y0: 0.3,
        x1: 0.8,
        y1: 0.9,
    },
];

const COLLAR: Fraction[] = [
    {
        id: 'collar-band',
        label: 'Collar band',
        x0: 0.1,
        y0: 0.15,
        x1: 0.9,
        y1: 0.85,
    },
];

export function zonesFor(panel: Panel): PlacementZone[] {
    const table =
        panel.id === 'front'
            ? FRONT
            : panel.id === 'back'
              ? BACK
              : panel.id === 'collar'
                ? COLLAR
                : SLEEVE;

    return table.map((zone) => ({
        id: zone.id,
        label: zone.label,
        x: round(panel.widthMm * zone.x0),
        y: round(panel.heightMm * zone.y0),
        width: round(panel.widthMm * (zone.x1 - zone.x0)),
        height: round(panel.heightMm * (zone.y1 - zone.y0)),
    }));
}

/** The attributes that fit an element inside a zone, centred and keeping its proportions. */
export function fitIntoZone(
    element: DesignElement,
    zone: PlacementZone,
): Partial<DesignElement> {
    if (element.type === 'text') {
        return fitText(element, zone);
    }

    if (element.type === 'line') {
        const line = element as LineElement;
        const factor = zone.width / Math.max(line.width, 1);

        return {
            x: zone.x,
            y: zone.y + (zone.height - line.height) / 2,
            width: zone.width,
            points: (line.points || [0, 0, line.width, 0]).map(
                (value, index) => (index % 2 === 0 ? value * factor : value),
            ),
        } as Partial<LineElement>;
    }

    const ratio = element.width / Math.max(element.height, 0.01);
    let width = zone.width;
    let height = width / ratio;

    if (height > zone.height) {
        height = zone.height;
        width = height * ratio;
    }

    return {
        x: round(zone.x + (zone.width - width) / 2),
        y: round(zone.y + (zone.height - height) / 2),
        width: round(width),
        height: round(height),
    };
}

function fitText(
    element: TextElement,
    zone: PlacementZone,
): Partial<TextElement> {
    let fontSize = element.fontSize;
    let layout = layoutText(
        { ...element, width: zone.width, fontSize },
        zone.width,
    );

    // Shrink until the whole block fits, never below a legible 4 mm.
    for (
        let pass = 0;
        pass < 24 && layout.height > zone.height && fontSize > 4;
        pass += 1
    ) {
        fontSize = Math.max(4, fontSize * 0.92);
        layout = layoutText(
            { ...element, width: zone.width, fontSize },
            zone.width,
        );
    }

    return {
        x: zone.x,
        y: round(zone.y + (zone.height - layout.height) / 2),
        width: zone.width,
        height: round(layout.height),
        fontSize: round(fontSize),
        align: 'center',
    };
}

function round(value: number): number {
    return Math.round(value * 10) / 10;
}
