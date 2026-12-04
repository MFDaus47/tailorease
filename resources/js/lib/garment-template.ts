export type PanelId =
    | 'front'
    | 'back'
    | 'sleeve_left'
    | 'sleeve_right'
    | 'collar';

export type PreviewTarget = 'atlasLeft' | 'atlasRight' | 'mesh:Collar' | 'none';

export type Panel = {
    id: PanelId;
    label: string;
    widthMm: number;
    heightMm: number;
    bleedMm: number;
    safeMm: number;
    /** Closed path in millimetres. The viewBox is 0 0 widthMm heightMm. */
    outline: string;
    preview: { target: PreviewTarget };
};

export type GarmentTemplate = {
    id: string;
    label: string;
    modelPath: string;
    size: string;
    note: string;
    panels: Panel[];
};

export type PanelRect = { x: number; y: number; width: number; height: number };

const cache = new Map<string, Promise<GarmentTemplate>>();

const PANEL_IDS: PanelId[] = [
    'front',
    'back',
    'sleeve_left',
    'sleeve_right',
    'collar',
];

export function templateIdFromModel(modelPath: string): string {
    const match = /\/models\/([A-Za-z0-9_.-]+)\.glb$/.exec(modelPath);

    return match?.[1] ?? 'mens_t_shirt';
}

export function modelForProduct(
    productType: string,
    modelPath: string | null,
): string {
    if (modelPath && /^\/models\/[\w.-]+\.glb$/.test(modelPath)) {
        return modelPath;
    }

    if (productType === 'polo') {
        return '/models/polo.glb';
    }

    if (productType === 'jersey') {
        return '/models/vneck_jersey.glb';
    }

    return '/models/mens_t_shirt.glb';
}

/** The designer's garment family for a model, so a polo opens as a polo. Unknown models read as a t-shirt. */
export function productTypeForModel(
    modelPath: string | null,
): 'tshirt' | 'polo' | 'jersey' {
    if (modelPath && /polo|collared/.test(modelPath)) {
        return 'polo';
    }

    if (modelPath && /jersey/.test(modelPath)) {
        return 'jersey';
    }

    return 'tshirt';
}

export function loadGarmentTemplate(
    modelPath: string,
): Promise<GarmentTemplate> {
    const id = templateIdFromModel(modelPath);
    const existing = cache.get(id);

    if (existing) {
        return existing;
    }

    const pending = fetch(`/templates/${id}.json`)
        .then((response) => {
            if (!response.ok) {
                throw new Error('The garment pattern could not be loaded.');
            }

            return response.json();
        })
        .then((value) => normalizeTemplate(value, modelPath));
    cache.set(id, pending);

    return pending;
}

export function panelById(
    template: GarmentTemplate,
    id: PanelId,
): Panel | null {
    return template.panels.find((panel) => panel.id === id) ?? null;
}

/** Fit a panel's millimetre box inside a pixel frame, keeping its aspect. */
export function panelFit(
    panel: Panel,
    frameX: number,
    frameY: number,
    frameWidth: number,
    frameHeight: number,
): PanelRect {
    const pad = 0.05;
    const innerW = frameWidth * (1 - pad * 2);
    const innerH = frameHeight * (1 - pad * 2);
    const aspect = panel.widthMm / panel.heightMm;
    let width = innerW;
    let height = width / aspect;

    if (height > innerH) {
        height = innerH;
        width = height * aspect;
    }

    return {
        x: frameX + (frameWidth - width) / 2,
        y: frameY + (frameHeight - height) / 2,
        width,
        height,
    };
}

export function sampleOutline(
    panel: Panel,
    count = 12,
): Array<{ x: number; y: number }> {
    if (typeof document === 'undefined') {
        return [];
    }

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.position = 'absolute';
    svg.style.left = '-9999px';
    path.setAttribute('d', panel.outline);
    svg.appendChild(path);
    document.body.appendChild(svg);

    const length = path.getTotalLength();
    const points: Array<{ x: number; y: number }> = [];

    try {
        if (length > 1) {
            const step = length / count;

            for (let index = 0; index < count; index += 1) {
                const point = path.getPointAtLength(step * index + step * 0.5);
                points.push({
                    x: point.x / panel.widthMm,
                    y: point.y / panel.heightMm,
                });
            }
        }
    } finally {
        svg.remove();
    }

    return points;
}

function normalizeTemplate(value: unknown, modelPath: string): GarmentTemplate {
    const source = (value ?? {}) as Partial<GarmentTemplate>;
    const panels = Array.isArray(source.panels)
        ? source.panels
              .map(normalizePanel)
              .filter((panel): panel is Panel => panel !== null)
        : [];

    if (panels.length === 0) {
        throw new Error('The garment pattern has no panels.');
    }

    return {
        id:
            typeof source.id === 'string'
                ? source.id
                : templateIdFromModel(modelPath),
        label: typeof source.label === 'string' ? source.label : 'Garment',
        modelPath:
            typeof source.modelPath === 'string' ? source.modelPath : modelPath,
        size: typeof source.size === 'string' ? source.size : 'M',
        note: typeof source.note === 'string' ? source.note : '',
        panels,
    };
}

function normalizePanel(value: unknown): Panel | null {
    const source = (value ?? {}) as Partial<Panel>;
    const id = PANEL_IDS.find((panelId) => panelId === source.id);

    if (!id || typeof source.outline !== 'string' || !source.outline) {
        return null;
    }

    const widthMm = Number(source.widthMm);
    const heightMm = Number(source.heightMm);
    const target = source.preview?.target;

    if (
        !Number.isFinite(widthMm) ||
        !Number.isFinite(heightMm) ||
        widthMm <= 0 ||
        heightMm <= 0
    ) {
        return null;
    }

    return {
        id,
        label: typeof source.label === 'string' ? source.label : id,
        widthMm,
        heightMm,
        bleedMm: Number.isFinite(Number(source.bleedMm))
            ? Number(source.bleedMm)
            : 10,
        safeMm: Number.isFinite(Number(source.safeMm))
            ? Number(source.safeMm)
            : 12,
        outline: source.outline,
        preview: {
            target:
                target === 'atlasLeft' ||
                target === 'atlasRight' ||
                target === 'mesh:Collar' ||
                target === 'none'
                    ? target
                    : 'none',
        },
    };
}
