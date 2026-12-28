import { Link } from '@inertiajs/react';
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * An order card: a 3D garment still on top, then the details. Pass `href` to make the whole card a link;
 * it lifts and straightens on hover. `tilt` is a few degrees at most, so a stack of cards does not sit
 * on one flat plane.
 */
export function SwatchCard({
    media,
    tilt = 0,
    href,
    className,
    children,
}: {
    media: ReactNode;
    tilt?: number;
    href?: string;
    className?: string;
    children: ReactNode;
}) {
    const classes = cn(
        'relative block overflow-hidden rounded-sm bg-card text-card-foreground shadow-[0_14px_24px_rgba(var(--shade),0.35)]',
        'rotate-(--tilt) transition-[translate,rotate,box-shadow] duration-300 ease-out',
        'focus-visible:outline-ring',
        href &&
            'hover:-translate-y-1 hover:rotate-0 hover:shadow-[0_22px_32px_rgba(var(--shade),0.4)]',
        className,
    );
    const style = { '--tilt': `${tilt}deg` } as CSSProperties;
    const inner = (
        <>
            {media}
            <div className="px-[18px] pt-3.5 pb-[18px]">{children}</div>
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
