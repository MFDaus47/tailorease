import { cn } from '@/lib/utils';

export type ButtonMarkState = 'sewn' | 'now' | 'todo';

const HOLES = [
    [-4, -4],
    [4, -4],
    [-4, 4],
    [4, 4],
] as const;

/**
 * A four-hole button. It is the stop on the order thread, and the mark on
 * primary actions: sewn = brass with red thread across, now = being sewn
 * (the thread draws in), todo = not yet.
 */
export function ButtonMark({
    state = 'sewn',
    className,
}: {
    state?: ButtonMarkState;
    className?: string;
}) {
    const sewn = state === 'sewn';
    const now = state === 'now';

    return (
        <svg
            viewBox="-16 -16 32 32"
            aria-hidden
            className={cn('size-8 overflow-visible', className)}
        >
            <circle
                r={14}
                className={
                    sewn
                        ? 'fill-brass'
                        : now
                          ? 'fill-background stroke-brass stroke-2'
                          : 'fill-background stroke-muted-foreground stroke-[1.4]'
                }
                strokeDasharray={state === 'todo' ? '3 3' : undefined}
            />
            {sewn && (
                <circle
                    r={10.5}
                    className="fill-none stroke-background/35"
                    strokeWidth={1.2}
                />
            )}
            {HOLES.map(([x, y]) => (
                <circle
                    key={`${x}${y}`}
                    cx={x}
                    cy={y}
                    r={1.7}
                    className={
                        sewn
                            ? 'fill-background'
                            : now
                              ? 'fill-brass'
                              : 'fill-muted-foreground opacity-60'
                    }
                />
            ))}
            {(sewn || now) && (
                <path
                    d="M-4 -4L4 4M4 -4L-4 4"
                    className={cn('fill-none stroke-thread', now && 'te-sew')}
                    strokeWidth={1.7}
                    strokeLinecap="round"
                    style={
                        now
                            ? {
                                  strokeDasharray: 40,
                                  strokeDashoffset: 40,
                                  animation:
                                      'te-sew 1.6s ease-in-out 0.6s infinite alternate',
                              }
                            : undefined
                    }
                />
            )}
        </svg>
    );
}
