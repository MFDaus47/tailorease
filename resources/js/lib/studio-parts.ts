import type { GarmentTemplate, PanelId } from './garment-template';
import type { PartKey } from './part-colors';

/** What the studio lets a person work on, in the order they are listed. */
export type StudioPart =
    | { id: 'style'; label: string; kind: 'style' }
    | { id: PartKey; label: string; kind: 'colour'; part: PartKey }
    | {
          id: 'front' | 'back' | 'sleeve-art';
          label: string;
          kind: 'art';
          panel: PanelId;
      }
    | { id: 'background'; label: string; kind: 'background' }
    | { id: 'kit'; label: string; kind: 'kit' };

export function partsFor(template: GarmentTemplate | null): StudioPart[] {
    const has = (id: PanelId) =>
        template
            ? template.panels.some((panel) => panel.id === id)
            : id === 'front' || id === 'back';
    const parts: StudioPart[] = [
        { id: 'style', label: 'Style', kind: 'style' },
        { id: 'body', label: 'Body', kind: 'colour', part: 'body' },
    ];

    if (has('sleeve_left')) {
        parts.push({
            id: 'sleeves',
            label: 'Sleeves',
            kind: 'colour',
            part: 'sleeves',
        });
    }

    if (has('collar')) {
        parts.push({
            id: 'collar',
            label: 'Collar',
            kind: 'colour',
            part: 'collar',
        });
    }

    parts.push(
        { id: 'background', label: 'Background', kind: 'background' },
        { id: 'front', label: 'Front art', kind: 'art', panel: 'front' },
        { id: 'back', label: 'Back art', kind: 'art', panel: 'back' },
    );

    if (has('sleeve_left')) {
        parts.push({
            id: 'sleeve-art',
            label: 'Sleeve art',
            kind: 'art',
            panel: 'sleeve_left',
        });
    }

    if (has('back')) {
        parts.push({ id: 'kit', label: 'Name & number', kind: 'kit' });
    }

    return parts;
}

/** Cloth colours, in rows a person can scan: neutrals, then colour by hue. */
export const CLOTH_COLOURS: { hex: string; label: string }[] = [
    { hex: '#ffffff', label: 'White' },
    { hex: '#f3ead6', label: 'Cream' },
    { hex: '#bdc3c7', label: 'Light grey' },
    { hex: '#7f8c8d', label: 'Heather grey' },
    { hex: '#2c3e50', label: 'Charcoal' },
    { hex: '#111111', label: 'Black' },
    { hex: '#c0392b', label: 'Red' },
    { hex: '#e67e22', label: 'Orange' },
    { hex: '#f39c12', label: 'Gold' },
    { hex: '#e1b12c', label: 'Yellow' },
    { hex: '#1e7a46', label: 'Green' },
    { hex: '#16a085', label: 'Teal' },
    { hex: '#2980b9', label: 'Sky blue' },
    { hex: '#1f4e9c', label: 'Royal blue' },
    { hex: '#0b1f4d', label: 'Navy' },
    { hex: '#8e44ad', label: 'Purple' },
    { hex: '#d980a8', label: 'Pink' },
    { hex: '#7a4a21', label: 'Brown' },
];

/** The cloth a new design starts on. It sits between Navy and Black, so it has a name but no swatch of its own. */
export const STARTING_CLOTH = { hex: '#1a1a2e', label: 'Midnight' };

/** What to call a cloth colour. One mixed by hand has no name, and a hex code means nothing to most people. */
export function clothName(hex: string): string {
    return (
        [...CLOTH_COLOURS, STARTING_CLOTH].find(
            (colour) => colour.hex.toLowerCase() === hex.toLowerCase(),
        )?.label ?? 'Your own colour'
    );
}
