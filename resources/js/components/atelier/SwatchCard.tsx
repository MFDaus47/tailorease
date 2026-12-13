import { Link } from '@inertiajs/react';
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * An order as a cloth swatch: a pinked strip in the garment's own colour, a brass pin, then the details.
 * Pass `href` to make the whole card a link; it lifts and straightens on hover.
 * `tilt` is a few degrees at most, so a stack of cards does not sit on one flat plane.
 */
export function SwatchCard({
    colour,
    tilt = 0,
    href,
    className,
    children,
}: {
    /** Any CSS colour, normally the order's garment colour. */
    colour: string;
    tilt?: number;
    href?: string;
    className?: string;
    children: ReactNode;
}) {
    const classes = cn(
        'relative block rounded-sm bg-card text-card-foreground shadow-[0_14px_24px_rgba(var(--shade),0.35)]',
        'rotate-(--tilt) transition-[translate,rotate,box-shadow] duration-300 ease-out',
        'focus-visible:outline-ring',
        href &&
            'hover:-translate-y-1 hover:rotate-0 hover:shadow-[0_22px_32px_rgba(var(--shade),0.4)]',
        className,
    );
    const style = { '--tilt': `${tilt}deg` } as CSSProperties;
    const inner = (
        <>
            <div
                aria-hidden
                className="relative h-[62px] rounded-t-sm texture-weave edge-pinked"
                style={{ backgroundColor: colour }}
            >
                <i className="absolute top-2.5 left-4 size-3.5 rounded-full bg-[radial-gradient(circle_at_35%_30%,#fff3c9,#d9ae55_45%,#8a6414)] shadow-[2px_3px_3px_rgba(0,0,0,0.45)]" />
            </div>
            <div className="-mt-1.5 px-[18px] pt-3.5 pb-[18px]">{children}</div>
        </>
    );

    return href ? (
        <Link href={href} className={classes} style={style}>
            {inner}
        </Link>
    ) : (
        <div className={classes} style={style}>
            {inner}
        </div>
    );
}
