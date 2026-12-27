import { useId } from 'react';
import type { BackgroundRecipe } from '../../lib/backgrounds/recipe';
import { backgroundShapes } from '../../lib/backgrounds/render';
import type { Panel } from '../../lib/garment-template';

/** Millimetres of cloth a thumbnail shows across. Small enough to read the pattern, and cheap to draw. */
const ACROSS = 260;

interface PatternArtProps {
    recipe: Partial<BackgroundRecipe>;
    cloth: string;
    x: number;
    y: number;
    width: number;
    height: number;
    /** A path in the outer drawing's own units to cut the pattern to. */
    clip?: string;
}

/** A piece of a background inside another SVG, drawn by the same code that prints it. */
export function PatternArt({
    recipe,
    cloth,
    x,
    y,
    width,
    height,
    clip,
}: PatternArtProps) {
    const id = useId().replace(/[^\w-]/g, '');
    const panel: Panel = {
        id: 'front',
        label: '',
        widthMm: ACROSS,
        heightMm: (ACROSS * height) / width,
        bleedMm: 0,
        safeMm: 0,
        outline: `M 0 0 L ${ACROSS} 0 L ${ACROSS} ${(ACROSS * height) / width} L 0 ${(ACROSS * height) / width} Z`,
        preview: { target: 'none' },
    };
    const shapes = backgroundShapes(
        { ...recipe, panels: ['front'], worn: 0 },
        panel,
        cloth,
    );

    return (
        <g clipPath={`url(#${id}-clip)`}>
            <defs>
                <clipPath id={`${id}-clip`}>
                    {clip ? (
                        <path d={clip} />
                    ) : (
                        <rect x={x} y={y} width={width} height={height} />
                    )}
                </clipPath>
                {shapes.map((shape, index) =>
                    typeof shape.fill === 'string' ? null : (
                        <linearGradient
                            key={index}
                            id={`${id}-${index}`}
                            gradientUnits="userSpaceOnUse"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2={panel.heightMm}
                        >
                            {shape.fill.map((stop) => (
                                <stop
                                    key={stop.at}
                                    offset={stop.at}
                                    stopColor={stop.color}
                                />
                            ))}
                        </linearGradient>
                    ),
                )}
            </defs>
            <g transform={`translate(${x} ${y}) scale(${width / ACROSS})`}>
                {shapes.map((shape, index) => {
                    const ink =
                        typeof shape.fill === 'string'
                            ? shape.fill
                            : `url(#${id}-${index})`;

                    return (
                        <path
                            key={index}
                            d={shape.path}
                            fill={shape.stroke ? 'none' : ink}
                            fillRule={shape.holes ? 'evenodd' : undefined}
                            stroke={shape.stroke ? ink : undefined}
                            strokeWidth={shape.stroke}
                        />
                    );
                })}
            </g>
        </g>
    );
}
