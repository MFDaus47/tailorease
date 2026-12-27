import type { BackgroundRecipe } from '../lib/backgrounds/recipe';
import type { DesignStep } from '../lib/design-history';
import type { PanelId } from '../lib/garment-template';
import type { PartColors } from '../lib/part-colors';

export type ElementType =
    | 'text'
    | 'image'
    | 'shape'
    | 'sticker'
    | 'line'
    | 'background';

export type ShapeType =
    | 'rect'
    | 'circle'
    | 'triangle'
    | 'star'
    | 'diamond'
    | 'hexagon';

export type ViewMode = '2d' | '3d';

export type ProductType = 'tshirt' | 'hoodie' | 'polo' | 'jersey';

export type PrintZone =
    | 'front'
    | 'back'
    | 'left_chest'
    | 'sleeve_left'
    | 'sleeve_right';

export interface BaseElement {
    id: string;
    type: ElementType;
    x: number;
    y: number;
    width: number;
    height: number;
    rotation: number;
    opacity: number;
    locked: boolean;
    visible: boolean;
    name: string;
    scaleX: number;
    scaleY: number;
    /** Which pattern panel this element belongs to. Older designs omit it and stay on the body. */
    panel?: ShirtView;
    /** `mm` positions are on the pattern piece. Older designs omit it and use the old stage pixels. */
    units?: 'mm';
}

export interface TextElement extends BaseElement {
    type: 'text';
    text: string;
    fontSize: number;
    fontFamily: string;
    fontStyle: 'normal' | 'italic';
    fontWeight: 'normal' | 'bold';
    textDecoration: '' | 'underline';
    fill: string;
    align: 'left' | 'center' | 'right';
    letterSpacing: number;
    lineHeight?: number;
    curvature?: number; // -100 to 100
    stroke?: string;
    strokeWidth?: number;
    shadowColor?: string;
    shadowBlur?: number;
    shadowOffsetX?: number;
    shadowOffsetY?: number;
    textTransform?: 'none' | 'uppercase' | 'lowercase';
}

/**
 * Where a picture came from in the customer's own Illustrator, PDF, EPS or SVG file. The picture is a
 * light copy for the screen; the shop's print file uses the page itself (App\Support\ImportedArtwork).
 */
export type ArtOrigin = {
    /** Page of the file, from 0. */
    page: number;
    /** The whole page's box as fractions of the picture: x, y, width, height. */
    place: [number, number, number, number];
    /** The picture is a mirror image of the page, as when one drawn sleeve is used for both arms. */
    mirror: boolean;
    /** The shape the page is cut to, in the same fractions, before any mirroring. */
    clip: [number, number][];
};

export interface ImageElement extends BaseElement {
    type: 'image';
    src: string;
    origin?: ArtOrigin;
}

export interface ShapeElement extends BaseElement {
    type: 'shape';
    shapeType: ShapeType;
    fill: string;
    stroke: string;
    strokeWidth: number;
    cornerRadius?: number;
    shadowColor?: string;
    shadowBlur?: number;
}

export interface StickerElement extends BaseElement {
    type: 'sticker';
    stickerId: string;
    svg: string;
}

export interface LineElement extends BaseElement {
    type: 'line';
    points: number[];
    stroke: string;
    strokeWidth: number;
    lineCap: 'butt' | 'round' | 'square';
    lineJoin: 'miter' | 'round' | 'bevel';
    dash: number[];
}

/**
 * A pattern printed across whole pieces, under everything else. It is one layer for the whole shirt:
 * `panels` says which pieces carry it, and `panel`, `x`, `y`, `width` and `height` are not used.
 */
export interface BackgroundElement extends BaseElement, BackgroundRecipe {
    type: 'background';
}

export type DesignElement =
    | TextElement
    | ImageElement
    | ShapeElement
    | StickerElement
    | LineElement
    | BackgroundElement;

export interface DesignZone {
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
}

export type ShirtView = PanelId;

export interface AlignmentGuide {
    orientation: 'horizontal' | 'vertical';
    position: number;
    type: 'center' | 'edge' | 'element';
}

export interface DesignerState {
    elements: DesignElement[];
    selectedId: string | null;
    shirtColor: string;
    /** Sleeve and collar colours when they differ from the body. */
    partColors: PartColors;
    activeView: ShirtView;
    viewMode: ViewMode;
    productType: ProductType;
    printZone: PrintZone;
    /** What undo and redo walk through, oldest first, and which of them is on screen. */
    history: DesignStep[];
    historyIndex: number;
    /** The design as it was opened, to tell whether there is work to lose. */
    opened: DesignStep;
    zoom: number;
    panX: number;
    panY: number;
    showGrid: boolean;
    snapEnabled: boolean;
    live3dDataUrl: string | null;
}
