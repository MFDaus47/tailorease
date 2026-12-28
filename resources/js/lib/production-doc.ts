import type { PanelId } from '@/lib/garment-template';
import { REST_PLACEMENT } from '@/lib/sheet-edit';
import type { CurvePush, Placement, SheetEdit } from '@/lib/sheet-edit';
import type { DesignElement, ShirtView } from '@/types/designer';

export type { PanelId };

export type PanelPush = {
    panel: PanelId;
    x: number;
    y: number;
    dx: number;
    dy: number;
};

export type ProductionDesign = {
    version: 1;
    garment: string;
    size: string;
    crop: boolean;
    panels: Partial<Record<PanelId, Placement>>;
    pushes: PanelPush[];
    upload?: { name: string } | null;
};

export const PANEL_VIEWS: { id: PanelId; label: string }[] = [
    { id: 'front', label: 'Front' },
    { id: 'back', label: 'Back' },
    { id: 'sleeve_left', label: 'Left sleeve' },
    { id: 'sleeve_right', label: 'Right sleeve' },
    { id: 'collar', label: 'Collar' },
];

const PANEL_IDS: PanelId[] = [
    'front',
    'back',
    'sleeve_left',
    'sleeve_right',
    'collar',
];

export function emptyDesign(
    garment: string,
    uploadName: string | null = null,
): ProductionDesign {
    return {
        version: 1,
        garment,
        size: 'M',
        crop: true,
        panels: {
            front: { ...REST_PLACEMENT },
            back: { ...REST_PLACEMENT },
        },
        pushes: [],
        upload: uploadName ? { name: uploadName } : null,
    };
}

export function placementOf(design: ProductionDesign, id: PanelId): Placement {
    return design.panels[id] ?? { ...REST_PLACEMENT };
}

export function elementOnPanel(
    element: DesignElement,
    view: ShirtView,
): boolean {
    if (element.type === 'background') {
        return element.panels.includes(view);
    }

    const panel = element.panel as string | undefined;

    if (!panel) {
        return view === 'front' || view === 'back';
    }

    if (panel === 'sleeve') {
        return view === 'sleeve_left' || view === 'sleeve_right';
    }

    return panel === view;
}

export function normalizeDesign(
    value: unknown,
    garment = '',
): ProductionDesign {
    const source = (value ?? {}) as Record<string, unknown>;

    if (
        source.version === 1 ||
        (source.panels &&
            typeof source.panels === 'object' &&
            !Array.isArray(source.panels))
    ) {
        return fromDocument(source, garment);
    }

    return fromSheet(source, garment);
}

export function toSheetEdit(design: ProductionDesign): SheetEdit {
    return {
        crop: design.crop,
        front: placementOf(design, 'front'),
        back: placementOf(design, 'back'),
        pushes: design.pushes.flatMap((push) => {
            if (push.panel !== 'front' && push.panel !== 'back') {
                return [];
            }

            return [
                {
                    half: push.panel,
                    x: push.x,
                    y: push.y,
                    dx: push.dx,
                    dy: push.dy,
                },
            ];
        }),
    };
}

export function designFromElements(
    garment: string,
    uploadName: string | null = null,
): ProductionDesign {
    return {
        ...emptyDesign(garment, uploadName),
        crop: false,
        panels: {},
        pushes: [],
    };
}

function fromDocument(
    source: Record<string, unknown>,
    garment: string,
): ProductionDesign {
    const panels = (source.panels ?? {}) as Record<string, unknown>;
    const upload = source.upload as { name?: unknown } | null | undefined;

    return {
        version: 1,
        garment:
            typeof source.garment === 'string' && source.garment
                ? source.garment
                : garment,
        size:
            typeof source.size === 'string' && source.size ? source.size : 'M',
        crop: source.crop !== false,
        panels: {
            ...readPlacement(panels.front, 'front'),
            ...readPlacement(panels.back, 'back'),
            ...readSleevePlacement(panels, 'sleeve_left'),
            ...readSleevePlacement(panels, 'sleeve_right'),
            ...readPlacement(panels.collar, 'collar'),
        },
        pushes: Array.isArray(source.pushes)
            ? source.pushes
                  .map(readPush)
                  .filter((push): push is PanelPush => push !== null)
            : [],
        upload:
            upload && typeof upload.name === 'string'
                ? { name: upload.name }
                : null,
    };
}

function fromSheet(
    source: Record<string, unknown>,
    garment: string,
): ProductionDesign {
    const front = readPlacement(source.front, 'front');
    const back = readPlacement(source.back, 'back');

    return {
        version: 1,
        garment,
        size: 'M',
        crop: source.crop !== false,
        panels: { ...front, ...back },
        pushes: Array.isArray(source.pushes)
            ? source.pushes
                  .map(readLegacyPush)
                  .filter((push): push is PanelPush => push !== null)
            : [],
        upload: null,
    };
}

function readSleevePlacement(
    panels: Record<string, unknown>,
    id: 'sleeve_left' | 'sleeve_right',
): Partial<Record<PanelId, Placement>> {
    const own = panels[id];
    const shared = panels.sleeve;
    const other =
        id === 'sleeve_left' ? panels.sleeve_right : panels.sleeve_left;

    if (own && typeof own === 'object') {
        return readPlacement(own, id);
    }

    if (shared && typeof shared === 'object') {
        return readPlacement(shared, id);
    }

    return readPlacement(other, id);
}

function readPlacement(
    value: unknown,
    id: PanelId,
): Partial<Record<PanelId, Placement>> {
    if (!value || typeof value !== 'object') {
        return {};
    }

    const source = value as Partial<Placement>;
    const scale = Number(source.scale);

    return {
        [id]: {
            panX: Number.isFinite(Number(source.panX))
                ? Number(source.panX)
                : 0,
            panY: Number.isFinite(Number(source.panY))
                ? Number(source.panY)
                : 0,
            scale: Number.isFinite(scale) && scale > 0 ? scale : 1,
        },
    };
}

function readPush(value: unknown): PanelPush | null {
    const source = (value ?? {}) as Partial<PanelPush> & Partial<CurvePush>;
    const panel =
        PANEL_IDS.find((id) => id === source.panel) ??
        (source.half === 'front' || source.half === 'back'
            ? source.half
            : null);
    const x = Number(source.x);
    const y = Number(source.y);
    const dx = Number(source.dx);
    const dy = Number(source.dy);

    if (
        !panel ||
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        !Number.isFinite(dx) ||
        !Number.isFinite(dy)
    ) {
        return null;
    }

    return { panel, x, y, dx, dy };
}

function readLegacyPush(value: unknown): PanelPush | null {
    const source = (value ?? {}) as Partial<CurvePush>;

    if (source.half !== 'front' && source.half !== 'back') {
        return readPush(value);
    }

    return readPush({ ...source, panel: source.half });
}
