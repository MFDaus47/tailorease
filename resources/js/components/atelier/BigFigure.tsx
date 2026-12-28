import { formatRM } from '@/lib/money';
import { cn } from '@/lib/utils';

/** Width of the line in ems: the small "RM" and its gap, then the digits. */
const RM_EM = 0.95;
const DIGIT_EM = 0.56;

/**
 * A key amount shown big: a small "RM" and the figure in the heading face, with an optional line of stitches
 * and a caption. The figure shrinks to the space it is given, so a large amount never runs off a phone.
 * Screen readers get the plain "RM 1,234.00" once.
 */
export function BigFigure({
    amount,
    caption,
    stitch = false,
    className,
}: {
    /** Ringgit, as formatRM takes it. */
    amount: number | string | null | undefined;
    caption?: string;
    stitch?: boolean;
    className?: string;
}) {
    const text = formatRM(amount);
    const figure = text.replace(/^RM\s*/, '');

    return (
        <p className={cn('@container block min-w-0', className)}>
            <span className="sr-only">{text}</span>
            <span
                aria-hidden
                style={
                    {
                        '--line-em': RM_EM + DIGIT_EM * figure.length,
                    } as React.CSSProperties
                }
                className="block font-display text-[min(4.75rem,calc(100cqi/var(--line-em)))] leading-[0.9] font-bold tracking-tighter whitespace-nowrap"
            >
                <span className="mr-[0.3em] align-baseline text-[0.34em] font-semibold tracking-normal text-muted-foreground">
                    RM
                </span>
                {figure}
            </span>
            {stitch && (
                <span
                    aria-hidden
                    className="mt-3 mb-2 block max-w-70 stitch-line"
                />
            )}
            {caption && (
                <span
                    className={cn(
                        'block text-sm text-muted-foreground',
                        !stitch && 'mt-1.5',
                    )}
                >
                    {caption}
                </span>
            )}
        </p>
    );
}
