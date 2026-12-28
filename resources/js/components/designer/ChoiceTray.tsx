import { ImagePlus, Shapes, Shuffle, Smile, Type } from 'lucide-react';
import { useRef, useState } from 'react';
import type { BackgroundRecipe } from '../../lib/backgrounds/recipe';
import type { GarmentTemplate, PanelId } from '../../lib/garment-template';
import type { PartColors, PartKey } from '../../lib/part-colors';
import { CLOTH_COLOURS, clothName } from '../../lib/studio-parts';
import type { StudioPart } from '../../lib/studio-parts';
import { buildLook, STUDIO_TEMPLATES } from '../../lib/studio-templates';
import type { Look } from '../../lib/studio-templates';
import type { TeamKit } from '../../lib/team-kit';
import type {
    BackgroundElement,
    DesignElement,
    ShapeType,
} from '../../types/designer';
import AssetLibrary from './AssetLibrary';
import type { LibrarySticker } from './AssetLibrary';
import BackgroundChoices from './BackgroundChoices';
import { PatternArt } from './PatternArt';

interface ChoiceTrayProps {
    part: StudioPart;
    template: GarmentTemplate | null;
    shirtColor: string;
    partColors: PartColors;
    onPartColor: (part: PartKey, color: string, control?: string) => void;
    onApplyLook: (look: Look) => void;
    background: BackgroundElement | null;
    /** An uploaded design lies over the whole shirt, so a background would not be seen. */
    backgroundHidden: boolean;
    onBackground: (
        change: Partial<BackgroundRecipe> | null,
        control?: string,
    ) => void;
    /** Layers on the piece being edited, and which one is open. */
    layers: DesignElement[];
    selectedId: string | null;
    activeView: PanelId;
    onView: (panel: PanelId) => void;
    onSelect: (id: string | null) => void;
    onAddText: () => void;
    onAddImage: (src: string, name: string) => void;
    /** Says why a chosen file was not added. */
    onWrongFile: (message: string) => void;
    onAddShape: (shape: ShapeType) => void;
    onAddLine: () => void;
    stickers: LibrarySticker[];
    onAddSticker: (sticker: { id: string; name: string; svg: string }) => void;
    /** The name and number already on the back, if any. */
    kit: TeamKit | null;
    onAddTeamKit: (kit: TeamKit) => void;
}

const SHAPES: { id: ShapeType; label: string }[] = [
    { id: 'rect', label: 'Box' },
    { id: 'circle', label: 'Circle' },
    { id: 'star', label: 'Star' },
    { id: 'triangle', label: 'Triangle' },
    { id: 'diamond', label: 'Diamond' },
    { id: 'hexagon', label: 'Hexagon' },
];

const KIT_FONTS = ['Bebas Neue', 'Oswald', 'Montserrat', 'Poppins'] as const;

/** What a browser can draw and the shop can print. Naming them also makes an iPhone hand over a JPG, not a HEIC. */
const PICTURES = [
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'image/svg+xml',
];

/** The server keeps pictures up to this size. */
const MAX_PICTURE_MB = 25;

const big =
    'flex min-h-14 min-w-20 flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/60 hover:bg-foreground/10';

const field =
    'w-full rounded-md border border-input bg-background px-2.5 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/25';

/** A tiny shirt drawn in the look's own colours, so a template is chosen by eye. */
function LookThumb({ look }: { look: Look }) {
    const sleeves = look.partColors.sleeves ?? look.shirtColor;
    const collar = look.partColors.collar ?? look.shirtColor;
    const stroke = 'rgba(0,0,0,0.25)';
    const background = look.elements.find(
        (element): element is BackgroundElement =>
            element.type === 'background',
    );

    return (
        <svg viewBox="0 0 100 90" className="h-16 w-full" aria-hidden="true">
            <path
                d="M30 8 L8 22 L16 40 L28 34 L28 82 L72 82 L72 34 L84 40 L92 22 L70 8 Z"
                fill={look.shirtColor}
                stroke={stroke}
            />
            {background && (
                <PatternArt
                    recipe={background}
                    cloth={look.shirtColor}
                    x={28}
                    y={8}
                    width={44}
                    height={74}
                    clip="M30 8 L28 22 L28 82 L72 82 L72 22 L70 8 L62 8 Q50 22 38 8 Z"
                />
            )}
            <path
                d="M30 8 L8 22 L16 40 L28 34 L30 22 Z"
                fill={sleeves}
                stroke={stroke}
            />
            <path
                d="M70 8 L92 22 L84 40 L72 34 L70 22 Z"
                fill={sleeves}
                stroke={stroke}
            />
            <path
                d="M38 8 Q50 22 62 8 L58 6 Q50 14 42 6 Z"
                fill={collar}
                stroke={stroke}
            />
        </svg>
    );
}

export default function ChoiceTray(props: ChoiceTrayProps) {
    const { part } = props;

    return (
        <section
            aria-label={part.label}
            className="max-h-[42vh] shrink-0 overflow-y-auto border-t border-border bg-card px-4 py-3 md:max-h-[34vh]"
        >
            {part.kind === 'colour' && <ColourChoices {...props} part={part} />}
            {part.kind === 'style' && <StyleChoices {...props} />}
            {part.kind === 'background' && (
                <BackgroundChoices
                    template={props.template}
                    shirtColor={props.shirtColor}
                    background={props.background}
                    hidden={props.backgroundHidden}
                    onBackground={props.onBackground}
                    sleeveColor={props.partColors.sleeves ?? props.shirtColor}
                    onPartColor={props.onPartColor}
                />
            )}
            {part.kind === 'art' && <ArtChoices {...props} />}
            {part.kind === 'kit' && <KitChoices {...props} />}
        </section>
    );
}

function ColourChoices({
    part,
    shirtColor,
    partColors,
    onPartColor,
}: ChoiceTrayProps & { part: Extract<StudioPart, { kind: 'colour' }> }) {
    const current =
        part.part === 'body'
            ? shirtColor
            : (partColors[part.part] ?? shirtColor);
    const following = part.part !== 'body' && !partColors[part.part];

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-bold text-foreground">
                    {part.label} colour{' '}
                    <span className="ml-2 text-sm font-normal text-muted-foreground">
                        {following ? 'Same as the body' : clothName(current)}
                    </span>
                </h2>
                {part.part !== 'body' && !following && (
                    <button
                        type="button"
                        onClick={() => onPartColor(part.part, shirtColor)}
                        className="rounded-full border border-border px-3 py-1 text-xs font-semibold text-foreground hover:bg-foreground/10"
                    >
                        Match the body
                    </button>
                )}
            </div>
            <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label={`${part.label} colours`}
            >
                {CLOTH_COLOURS.map((colour) => {
                    const active =
                        !following &&
                        colour.hex.toLowerCase() === current.toLowerCase();

                    return (
                        <button
                            key={colour.hex}
                            type="button"
                            title={colour.label}
                            aria-label={colour.label}
                            aria-pressed={active}
                            onClick={() => onPartColor(part.part, colour.hex)}
                            style={{ background: colour.hex }}
                            className={`h-10 w-10 rounded-full border border-foreground/25 transition-transform hover:scale-110 ${active ? 'ring-2 ring-primary ring-offset-2 ring-offset-card' : ''}`}
                        />
                    );
                })}
                <label className="flex h-10 items-center gap-2 rounded-full border border-border px-3 text-xs font-semibold text-foreground">
                    Any colour
                    <input
                        type="color"
                        value={
                            /^#[0-9a-f]{6}$/i.test(current)
                                ? current
                                : '#000000'
                        }
                        onChange={(event) =>
                            onPartColor(part.part, event.target.value)
                        }
                        className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                </label>
            </div>
        </div>
    );
}

function StyleChoices({ template, onApplyLook }: ChoiceTrayProps) {
    const [last, setLast] = useState(-1);

    if (!template) {
        return (
            <p className="text-sm text-muted-foreground">
                Loading the garment pattern…
            </p>
        );
    }

    const looks = STUDIO_TEMPLATES.map((spec) => ({
        spec,
        look: buildLook(spec, template),
    }));
    const wear = (index: number) => {
        setLast(index);
        onApplyLook(looks[index].look);
    };

    return (
        <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-foreground">
                    Start from a style{' '}
                    <span className="ml-2 text-sm font-normal text-muted-foreground">
                        You can change every part after.
                    </span>
                </h2>
                <button
                    type="button"
                    onClick={() => {
                        // Any style but the one that is on, or a tap could seem to do nothing.
                        const others = looks.length - (last < 0 ? 0 : 1);
                        const step = 1 + Math.floor(Math.random() * others);
                        wear((last + step) % looks.length);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-foreground hover:bg-foreground/10"
                >
                    <Shuffle size={14} aria-hidden="true" /> Surprise me
                </button>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
                {looks.map(({ spec, look }, index) => (
                    <button
                        key={spec.id}
                        type="button"
                        onClick={() => wear(index)}
                        className="flex w-28 shrink-0 flex-col items-center gap-1 rounded-xl border border-border bg-secondary p-2 text-center transition-colors hover:border-primary/60"
                    >
                        <LookThumb look={look} />
                        <span className="text-sm font-bold text-foreground">
                            {spec.name}
                        </span>
                        <span className="text-[11px] leading-tight text-muted-foreground">
                            {spec.blurb}
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}

function ArtChoices({
    part,
    template,
    layers,
    selectedId,
    activeView,
    onView,
    onSelect,
    onAddText,
    onAddImage,
    onWrongFile,
    onAddShape,
    onAddLine,
    stickers,
    onAddSticker,
}: ChoiceTrayProps) {
    const fileRef = useRef<HTMLInputElement>(null);
    const [more, setMore] = useState<'sticker' | 'shape' | null>(null);
    const sleeves = part.kind === 'art' && part.id === 'sleeve-art';
    const piece = sleeves
        ? activeView
        : part.kind === 'art'
          ? part.panel
          : 'front';
    const hasPanel =
        template?.panels.some((panel) => panel.id === piece) ?? false;

    const readFile = (file: File | undefined) => {
        if (!file) {
            return;
        }

        if (!PICTURES.includes(file.type)) {
            onWrongFile(
                /\.(ai|pdf|eps)$/i.test(file.name)
                    ? 'Upload AI, PDF and EPS files on the order form. Here you can add a PNG, JPG, WebP, GIF or SVG.'
                    : 'That file can\u2019t be added. Use a PNG, JPG, WebP, GIF or SVG picture.',
            );

            return;
        }

        if (file.size > MAX_PICTURE_MB * 1024 * 1024) {
            onWrongFile(
                `That picture is over ${MAX_PICTURE_MB} MB. Use a smaller one.`,
            );

            return;
        }

        const reader = new FileReader();
        reader.onload = () => onAddImage(reader.result as string, file.name);
        reader.onerror = () =>
            onWrongFile('That picture could not be read. Try another one.');
        reader.readAsDataURL(file);
    };

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-foreground">
                    {part.label}{' '}
                    <span className="ml-2 text-sm font-normal text-muted-foreground">
                        {layers.length === 0
                            ? 'Nothing here yet. Add something.'
                            : `${layers.length} on this piece`}
                    </span>
                </h2>
                {sleeves && (
                    <div
                        className="flex rounded-lg border border-border bg-secondary p-0.5"
                        role="group"
                        aria-label="Which sleeve"
                    >
                        {(['sleeve_left', 'sleeve_right'] as const).map(
                            (id) => (
                                <button
                                    key={id}
                                    type="button"
                                    aria-pressed={activeView === id}
                                    onClick={() => onView(id)}
                                    className={`rounded-md px-3 py-1 text-xs font-semibold ${activeView === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                                >
                                    {id === 'sleeve_left' ? 'Left' : 'Right'}
                                </button>
                            ),
                        )}
                    </div>
                )}
            </div>

            <input
                ref={fileRef}
                type="file"
                accept={PICTURES.join()}
                className="hidden"
                aria-label="Upload image file"
                onChange={(event) => {
                    readFile(event.target.files?.[0]);
                    event.target.value = '';
                }}
            />
            <div className="flex flex-wrap gap-2">
                <button
                    type="button"
                    disabled={!hasPanel}
                    className={big}
                    onClick={() => {
                        setMore(null);
                        onAddText();
                    }}
                >
                    <Type size={20} aria-hidden="true" /> Text
                </button>
                <button
                    type="button"
                    disabled={!hasPanel}
                    className={big}
                    onClick={() => {
                        setMore(null);
                        fileRef.current?.click();
                    }}
                >
                    <ImagePlus size={20} aria-hidden="true" /> Logo or photo
                </button>
                <button
                    type="button"
                    disabled={!hasPanel}
                    className={`${big} ${more === 'sticker' ? 'border-primary' : ''}`}
                    aria-expanded={more === 'sticker'}
                    onClick={() =>
                        setMore(more === 'sticker' ? null : 'sticker')
                    }
                >
                    <Smile size={20} aria-hidden="true" /> Sticker
                </button>
                <button
                    type="button"
                    disabled={!hasPanel}
                    className={`${big} ${more === 'shape' ? 'border-primary' : ''}`}
                    aria-expanded={more === 'shape'}
                    onClick={() => setMore(more === 'shape' ? null : 'shape')}
                >
                    <Shapes size={20} aria-hidden="true" /> Shape
                </button>
            </div>

            {more === 'shape' && (
                <div className="flex flex-wrap gap-2">
                    {SHAPES.map((shape) => (
                        <button
                            key={shape.id}
                            type="button"
                            className="rounded-full border border-border bg-secondary px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-foreground/10"
                            onClick={() => onAddShape(shape.id)}
                        >
                            {shape.label}
                        </button>
                    ))}
                    <button
                        type="button"
                        className="rounded-full border border-border bg-secondary px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-foreground/10"
                        onClick={onAddLine}
                    >
                        Line
                    </button>
                </div>
            )}
            {more === 'sticker' && (
                <AssetLibrary stickers={stickers} onAddSticker={onAddSticker} />
            )}

            {layers.length > 0 && (
                <div
                    className="flex flex-wrap items-center gap-1.5"
                    role="group"
                    aria-label="Layers on this piece"
                >
                    <span className="text-xs font-medium text-muted-foreground">
                        Tap one to edit
                    </span>
                    {layers.map((layer) => (
                        <button
                            key={layer.id}
                            type="button"
                            aria-pressed={layer.id === selectedId}
                            onClick={() =>
                                onSelect(
                                    layer.id === selectedId ? null : layer.id,
                                )
                            }
                            className={`max-w-40 truncate rounded-full border px-3 py-1 text-xs font-medium ${layer.id === selectedId ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-secondary text-foreground hover:bg-foreground/10'}`}
                        >
                            {layer.type === 'text'
                                ? layer.text || layer.name
                                : layer.name}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

function KitChoices({ kit: worn, onAddTeamKit }: ChoiceTrayProps) {
    const [kit, setKit] = useState<TeamKit>(
        () => worn ?? { name: '', number: '10', fontFamily: 'Bebas Neue' },
    );
    // A font picked under Fine-tune stays in the list, so the box never shows a different one.
    const fonts = [...new Set<string>([...KIT_FONTS, kit.fontFamily])];

    return (
        <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
                event.preventDefault();
                onAddTeamKit(kit);
            }}
        >
            <h2 className="text-base font-bold text-foreground">
                Name and number{' '}
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                    Goes on the back, centred.
                </span>
            </h2>
            <div className="grid gap-2 sm:grid-cols-[1fr_96px_160px_auto]">
                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Name
                    <input
                        className={field}
                        value={kit.name}
                        maxLength={16}
                        placeholder="Surname"
                        onChange={(event) =>
                            setKit({ ...kit, name: event.target.value })
                        }
                    />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Number
                    <input
                        className={field}
                        value={kit.number}
                        maxLength={3}
                        inputMode="numeric"
                        onChange={(event) =>
                            setKit({ ...kit, number: event.target.value })
                        }
                    />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Lettering
                    <select
                        className={field}
                        value={kit.fontFamily}
                        onChange={(event) =>
                            setKit({ ...kit, fontFamily: event.target.value })
                        }
                    >
                        {fonts.map((font) => (
                            <option key={font} value={font}>
                                {font}
                            </option>
                        ))}
                    </select>
                </label>
                <button
                    type="submit"
                    className="self-end rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:brightness-110"
                >
                    {worn ? 'Update the back' : 'Add to back'}
                </button>
            </div>
        </form>
    );
}
