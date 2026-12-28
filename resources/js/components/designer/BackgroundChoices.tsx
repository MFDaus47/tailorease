import { ArrowLeftRight, Ban, Shuffle } from 'lucide-react';
import { useState } from 'react';
import { COLOUR_SETS, tonesOf } from '../../lib/backgrounds/colour-sets';
import {
    FADES,
    LIMITS,
    PATTERNS,
    recipeFor,
    SIDES,
} from '../../lib/backgrounds/recipe';
import type { BackgroundRecipe, PatternId } from '../../lib/backgrounds/recipe';
import type { GarmentTemplate, PanelId } from '../../lib/garment-template';
import { HEX } from '../../lib/part-colors';
import type { PartKey } from '../../lib/part-colors';
import { CLOTH_COLOURS } from '../../lib/studio-parts';
import type { BackgroundElement } from '../../types/designer';
import { PatternArt } from './PatternArt';

interface BackgroundChoicesProps {
    template: GarmentTemplate | null;
    shirtColor: string;
    sleeveColor: string;
    background: BackgroundElement | null;
    hidden: boolean;
    /** Null removes the background. Name the control for a slider, so one drag is one undo. */
    onBackground: (
        change: Partial<BackgroundRecipe> | null,
        control?: string,
    ) => void;
    onPartColor: (part: PartKey, color: string, control?: string) => void;
}

/** The part of the shirt the pattern and colour choices change. */
type Target = 'body' | 'sleeves';

const TABS = [
    { id: 'pattern', label: 'Pattern' },
    { id: 'colours', label: 'Colours' },
    { id: 'fade', label: 'Size and fade' },
    { id: 'sides', label: 'Side panels' },
] as const;

type Tab = (typeof TABS)[number]['id'];

const PLACES: { label: string; panels: PanelId[] }[] = [
    { label: 'Front', panels: ['front'] },
    { label: 'Back', panels: ['back'] },
    { label: 'Sleeves', panels: ['sleeve_left', 'sleeve_right'] },
    { label: 'Collar', panels: ['collar'] },
];

const pill = (on: boolean) =>
    `rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-secondary text-foreground hover:bg-foreground/10'}`;

const quiet =
    'inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-foreground/10';

const percent = (value: number) => `${Math.round(value * 100)}%`;

/** One name for the two changes a single tap makes, the cloth and the pattern on it, so one undo takes back both. */
const oneTap = () => `tap-${Date.now()}`;

export default function BackgroundChoices({
    template,
    shirtColor,
    sleeveColor,
    background,
    hidden,
    onBackground,
    onPartColor,
}: BackgroundChoicesProps) {
    const [tab, setTab] = useState<Tab>('pattern');
    const shown = background ? tab : 'pattern';
    const [chosen, setChosen] = useState<Target>('body');
    const hasSleeves = !!(
        background?.panels.includes('sleeve_left') &&
        template?.panels.some((panel) => panel.id === 'sleeve_left')
    );
    const target = hasSleeves ? chosen : 'body';
    const own = target === 'sleeves' ? sleeveColor : shirtColor;
    const cloth = HEX.test(own) ? own : '#ffffff';
    const worn =
        background &&
        recipeFor(background, target === 'sleeves' ? 'sleeve_left' : 'front');
    const colors = worn?.colors ?? tonesOf(cloth);
    const differs =
        shown === 'pattern'
            ? !!background?.sleevePattern
            : !!background?.sleeveColors ||
              sleeveColor.toLowerCase() !== shirtColor.toLowerCase();

    const pickPattern = (pattern: PatternId) => {
        if (!background) {
            onBackground({ pattern, colors: tonesOf(cloth) });
        } else if (target === 'sleeves') {
            // Picking the body's pattern makes the sleeves follow it again.
            onBackground({
                sleevePattern: pattern === background.pattern ? null : pattern,
            });
        } else {
            onBackground({ pattern });
        }
    };

    const clearPattern = () =>
        onBackground(
            background && target === 'sleeves'
                ? {
                      panels: background.panels.filter(
                          (id) => id !== 'sleeve_left' && id !== 'sleeve_right',
                      ),
                  }
                : null,
        );

    const followBody = () => {
        if (shown === 'pattern') {
            onBackground({ sleevePattern: null });
        } else {
            const tap = oneTap();
            onPartColor('sleeves', shirtColor, tap);
            onBackground({ sleeveColors: null }, tap);
        }
    };

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-foreground">
                    Background{' '}
                    {!background && (
                        <span className="ml-2 text-sm font-normal text-muted-foreground">
                            Pick a pattern to print across the shirt.
                        </span>
                    )}
                </h2>
                {background && (
                    <div
                        className="flex max-w-full overflow-x-auto rounded-lg border border-border bg-secondary p-0.5"
                        role="group"
                        aria-label="Background settings"
                    >
                        {TABS.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                aria-pressed={shown === item.id}
                                onClick={() => setTab(item.id)}
                                className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold ${shown === item.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {hidden && (
                <p className="text-xs text-muted-foreground">
                    Your uploaded design covers the whole shirt, so a background
                    stays hidden underneath it.
                </p>
            )}

            {hasSleeves && (shown === 'pattern' || shown === 'colours') && (
                <div className="flex flex-wrap items-center gap-2">
                    <div
                        className="flex flex-wrap gap-2"
                        role="group"
                        aria-label="Which part to change"
                    >
                        {(
                            [
                                ['body', 'Body'],
                                ['sleeves', 'Sleeves'],
                            ] as const
                        ).map(([id, label]) => (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={target === id}
                                onClick={() => setChosen(id)}
                                className={pill(target === id)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    {target === 'sleeves' &&
                        (differs ? (
                            <button
                                type="button"
                                onClick={followBody}
                                className={quiet}
                            >
                                Same as body
                            </button>
                        ) : (
                            <span className="text-xs text-muted-foreground">
                                Same as the body until you change it.
                            </span>
                        ))}
                </div>
            )}

            {shown === 'pattern' && (
                <>
                    <div
                        className="flex gap-2 overflow-x-auto pb-1"
                        role="group"
                        aria-label="Patterns"
                    >
                        <button
                            type="button"
                            aria-pressed={!background}
                            onClick={clearPattern}
                            className={`flex w-20 shrink-0 flex-col items-center gap-1 rounded-xl border bg-secondary p-1.5 ${background ? 'border-border hover:border-primary/60' : 'border-primary ring-1 ring-primary'}`}
                        >
                            <span className="flex h-16 w-full items-center justify-center text-muted-foreground">
                                <Ban size={22} aria-hidden="true" />
                            </span>
                            <span className="text-xs font-semibold text-foreground">
                                None
                            </span>
                        </button>
                        {PATTERNS.map((pattern) => {
                            const on = worn?.pattern === pattern.id;

                            return (
                                <button
                                    key={pattern.id}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => pickPattern(pattern.id)}
                                    className={`flex w-20 shrink-0 flex-col items-center gap-1 rounded-xl border bg-secondary p-1.5 transition-colors ${on ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-primary/60'}`}
                                >
                                    <svg
                                        viewBox="0 0 68 64"
                                        className="h-16 w-full rounded-lg"
                                        aria-hidden="true"
                                    >
                                        <rect
                                            width="68"
                                            height="64"
                                            fill={cloth}
                                        />
                                        <PatternArt
                                            recipe={{
                                                pattern: pattern.id,
                                                colors,
                                                fade:
                                                    pattern.id === 'plain'
                                                        ? 'up'
                                                        : 'none',
                                                reach: 1,
                                            }}
                                            cloth={cloth}
                                            x={0}
                                            y={0}
                                            width={68}
                                            height={64}
                                        />
                                    </svg>
                                    <span className="text-xs font-semibold whitespace-nowrap text-foreground">
                                        {pattern.label}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                    {background && (
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-medium text-muted-foreground">
                                Print it on
                            </span>
                            {PLACES.filter((place) =>
                                place.panels.some((id) =>
                                    template?.panels.some(
                                        (panel) => panel.id === id,
                                    ),
                                ),
                            ).map((place) => {
                                const on = place.panels.every((id) =>
                                    background.panels.includes(id),
                                );

                                return (
                                    <button
                                        key={place.label}
                                        type="button"
                                        aria-pressed={on}
                                        onClick={() =>
                                            onBackground({
                                                panels: on
                                                    ? background.panels.filter(
                                                          (id) =>
                                                              !place.panels.includes(
                                                                  id,
                                                              ),
                                                      )
                                                    : [
                                                          ...background.panels,
                                                          ...place.panels,
                                                      ],
                                            })
                                        }
                                        className={pill(on)}
                                    >
                                        {place.label}
                                    </button>
                                );
                            })}
                            <button
                                type="button"
                                onClick={() =>
                                    onBackground({ seed: background.seed + 1 })
                                }
                                className={`ml-auto ${quiet}`}
                            >
                                <Shuffle size={14} aria-hidden="true" /> New
                                arrangement
                            </button>
                        </div>
                    )}
                </>
            )}

            {background && shown === 'colours' && (
                <Colours
                    target={target}
                    cloth={cloth}
                    colors={colors}
                    background={background}
                    onBackground={onBackground}
                    onCloth={(color, control) =>
                        onPartColor(target, color, control)
                    }
                />
            )}

            {background && shown === 'fade' && (
                <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                    <Choice
                        label="Fade"
                        options={FADES}
                        value={background.fade}
                        onPick={(fade) => onBackground({ fade })}
                        wide
                    />
                    <Slider
                        label="Size"
                        value={background.scale}
                        limits={LIMITS.scale}
                        text={percent(background.scale)}
                        onChange={(scale) => onBackground({ scale }, 'scale')}
                    />
                    <Slider
                        label="Angle"
                        value={background.angle}
                        limits={LIMITS.angle}
                        step={5}
                        text={`${background.angle}°`}
                        onChange={(angle) => onBackground({ angle }, 'angle')}
                    />
                    <Slider
                        label="Fade length"
                        value={background.reach}
                        limits={LIMITS.reach}
                        text={percent(background.reach)}
                        disabled={background.fade === 'none'}
                        onChange={(reach) => onBackground({ reach }, 'reach')}
                    />
                    <Slider
                        label="Strength"
                        value={background.strength}
                        limits={LIMITS.strength}
                        text={percent(background.strength)}
                        onChange={(strength) =>
                            onBackground({ strength }, 'strength')
                        }
                    />
                    <Slider
                        label="Worn look"
                        value={background.worn}
                        limits={LIMITS.worn}
                        text={
                            background.worn === 0
                                ? 'Off'
                                : percent(background.worn)
                        }
                        onChange={(worn) => onBackground({ worn }, 'worn')}
                    />
                </div>
            )}

            {background && shown === 'sides' && (
                <div className="flex flex-col gap-3">
                    <Choice
                        label="Side panels"
                        options={SIDES}
                        value={background.sides}
                        onPick={(sides) => onBackground({ sides })}
                    />
                    {background.sides !== 'none' && (
                        <SideColours
                            background={background}
                            onBackground={onBackground}
                        />
                    )}
                </div>
            )}
        </div>
    );
}

function Colours({
    target,
    cloth,
    colors,
    background,
    onBackground,
    onCloth,
}: {
    target: Target;
    cloth: string;
    colors: [string, string];
    background: BackgroundElement;
    onBackground: BackgroundChoicesProps['onBackground'];
    onCloth: (color: string, control?: string) => void;
}) {
    const [slot, setSlot] = useState<'main' | 'second' | 'cloth'>('main');
    const [main, second] = colors;
    const sleeves = target === 'sleeves';
    const setColors = (next: [string, string], control?: string) =>
        onBackground(
            sleeves ? { sleeveColors: next } : { colors: next },
            control,
        );
    const slots = [
        { id: 'main', label: 'Pattern', color: main },
        { id: 'second', label: 'Second colour', color: second },
        { id: 'cloth', label: sleeves ? 'Sleeve' : 'Shirt', color: cloth },
    ] as const;
    const current = slots.find((item) => item.id === slot) ?? slots[0];

    const pick = (color: string) => {
        if (slot === 'cloth') {
            onCloth(color);
        } else {
            setColors(
                slot === 'main' ? [color, second] : [main, color],
                `${target}-${slot}`,
            );
        }
    };

    return (
        <div className="flex flex-col gap-3">
            <div
                className="flex gap-2 overflow-x-auto pb-1"
                role="group"
                aria-label="Colour sets"
            >
                {COLOUR_SETS.map((set) => (
                    <button
                        key={set.name}
                        type="button"
                        onClick={() => {
                            const tap = oneTap();
                            onCloth(set.shirt, tap);

                            if (sleeves) {
                                setColors(set.colors, tap);

                                return;
                            }

                            onBackground(
                                {
                                    colors: set.colors,
                                    sideColor: set.side,
                                    trimColor: set.colors.find(
                                        (color) => color !== set.side,
                                    ),
                                },
                                tap,
                            );
                        }}
                        className="flex shrink-0 items-center gap-2 rounded-full border border-border bg-secondary py-1 pr-3 pl-1 text-xs font-semibold whitespace-nowrap text-foreground hover:border-primary/60"
                    >
                        <span
                            aria-hidden="true"
                            className="flex h-6 w-12 overflow-hidden rounded-full border border-foreground/25"
                        >
                            {[set.shirt, ...set.colors].map((color) => (
                                <span
                                    key={color}
                                    className="flex-1"
                                    style={{ background: color }}
                                />
                            ))}
                        </span>
                        {set.name}
                    </button>
                ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <div
                    className="flex flex-wrap gap-2"
                    role="group"
                    aria-label="Which colour to change"
                >
                    {slots.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            aria-pressed={slot === item.id}
                            onClick={() => setSlot(item.id)}
                            className={`inline-flex items-center gap-2 ${pill(slot === item.id)}`}
                        >
                            <span
                                aria-hidden="true"
                                className="h-4 w-4 rounded-full border border-foreground/30"
                                style={{ background: item.color }}
                            />
                            {item.label}
                        </button>
                    ))}
                </div>
                <button
                    type="button"
                    onClick={() => setColors([second, main])}
                    className={quiet}
                >
                    <ArrowLeftRight size={14} aria-hidden="true" /> Swap
                </button>
                <button
                    type="button"
                    onClick={() => setColors(tonesOf(cloth))}
                    className={quiet}
                >
                    {sleeves ? 'Match the sleeve' : 'Match the shirt'}
                </button>
                {!sleeves && (
                    <button
                        type="button"
                        role="switch"
                        aria-checked={background.colorMode === 'blend'}
                        onClick={() =>
                            onBackground({
                                colorMode:
                                    background.colorMode === 'blend'
                                        ? 'mix'
                                        : 'blend',
                            })
                        }
                        className={`sm:ml-auto ${pill(background.colorMode === 'blend')}`}
                    >
                        Blend top to hem
                    </button>
                )}
            </div>
            <Palette
                label={`${current.label} colours`}
                value={current.color}
                onPick={pick}
            />
        </div>
    );
}

function SideColours({
    background,
    onBackground,
}: {
    background: BackgroundElement;
    onBackground: BackgroundChoicesProps['onBackground'];
}) {
    const [slot, setSlot] = useState<'sideColor' | 'trimColor'>('sideColor');
    // A straight panel is one block of colour, with nothing to trim.
    const hasTrim = background.sides !== 'straight';
    const current = hasTrim ? slot : 'sideColor';

    return (
        <>
            {hasTrim && (
                <div
                    className="flex flex-wrap gap-2"
                    role="group"
                    aria-label="Which side colour to change"
                >
                    {(
                        [
                            ['sideColor', 'Panel'],
                            ['trimColor', 'Trim'],
                        ] as const
                    ).map(([id, label]) => (
                        <button
                            key={id}
                            type="button"
                            aria-pressed={current === id}
                            onClick={() => setSlot(id)}
                            className={`inline-flex items-center gap-2 ${pill(current === id)}`}
                        >
                            <span
                                aria-hidden="true"
                                className="h-4 w-4 rounded-full border border-foreground/30"
                                style={{ background: background[id] }}
                            />
                            {label}
                        </button>
                    ))}
                </div>
            )}
            <Palette
                label={
                    current === 'sideColor'
                        ? 'Side panel colour'
                        : 'Trim colour'
                }
                value={background[current]}
                onPick={(color) => onBackground({ [current]: color }, current)}
            />
        </>
    );
}

function Palette({
    label,
    value,
    onPick,
}: {
    label: string;
    value: string;
    onPick: (color: string) => void;
}) {
    return (
        <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
            {CLOTH_COLOURS.map((colour) => (
                <button
                    key={colour.hex}
                    type="button"
                    title={colour.label}
                    aria-label={colour.label}
                    aria-pressed={
                        colour.hex.toLowerCase() === value.toLowerCase()
                    }
                    onClick={() => onPick(colour.hex)}
                    style={{ background: colour.hex }}
                    className={`h-8 w-8 rounded-full border border-foreground/25 transition-transform hover:scale-110 ${colour.hex.toLowerCase() === value.toLowerCase() ? 'ring-2 ring-primary ring-offset-2 ring-offset-card' : ''}`}
                />
            ))}
            <label className="flex h-8 items-center gap-2 rounded-full border border-border px-3 text-xs font-semibold text-foreground">
                Any colour
                <input
                    type="color"
                    value={value}
                    onChange={(event) => onPick(event.target.value)}
                    className="h-5 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                />
            </label>
        </div>
    );
}

function Choice<T extends string>({
    label,
    options,
    value,
    onPick,
    wide = false,
}: {
    label: string;
    options: readonly { id: T; label: string }[];
    value: T;
    onPick: (id: T) => void;
    wide?: boolean;
}) {
    return (
        <div
            className={`flex flex-wrap gap-2 ${wide ? 'sm:col-span-full' : ''}`}
            role="group"
            aria-label={label}
        >
            {options.map((option) => (
                <button
                    key={option.id}
                    type="button"
                    aria-pressed={value === option.id}
                    onClick={() => onPick(option.id)}
                    className={pill(value === option.id)}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}

function Slider({
    label,
    value,
    limits,
    text,
    step = 0.05,
    disabled = false,
    onChange,
}: {
    label: string;
    value: number;
    limits: { min: number; max: number };
    text: string;
    step?: number;
    disabled?: boolean;
    onChange: (value: number) => void;
}) {
    return (
        <label
            className={`flex items-center gap-3 text-xs font-medium text-muted-foreground ${disabled ? 'opacity-40' : ''}`}
        >
            <span className="w-20 shrink-0">{label}</span>
            <input
                type="range"
                min={limits.min}
                max={limits.max}
                step={step}
                value={value}
                disabled={disabled}
                aria-valuetext={text}
                onChange={(event) => onChange(Number(event.target.value))}
                className="h-8 min-w-0 flex-1 cursor-pointer accent-primary disabled:cursor-default"
            />
            <span className="w-10 text-right text-foreground tabular-nums">
                {text}
            </span>
        </label>
    );
}
