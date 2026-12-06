import { cn } from '@/lib/utils';

/**
 * A chalk tick or cross that draws itself in, with a word beside it: Paid, Verified, Accepted, Rejected.
 * Place it with `className` (for example "absolute top-4 right-3.5"). With reduced motion it is simply drawn.
 */
export function ChalkMark({
    kind = 'tick',
    children,
    className,
}: {
    kind?: 'tick' | 'cross';
    children: string;
    className?: string;
}) {
    const tick = kind === 'tick';

    return (
        <span
            className={cn(
                'inline-flex items-center gap-2 rounded-full border-[1.5px] bg-card py-1.5 pr-3.5 pl-2 font-display text-[22px] leading-none font-bold',
                tick ? 'border-sage text-sage' : 'border-thread text-thread',
                className,
            )}
        >
            <svg
                viewBox="0 0 26 26"
                aria-hidden
                className="size-[26px] fill-none stroke-current"
            >
                <path
                    d={tick ? 'M4 14l6 6L22 6' : 'M6 6l14 14M20 6L6 20'}
                    className="te-draw"
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{
                        strokeDasharray: 26,
                        ['--len' as string]: 26,
                        animation: 'te-draw 0.5s ease-out both',
                    }}
                />
            </svg>
            {children}
        </span>
    );
}
