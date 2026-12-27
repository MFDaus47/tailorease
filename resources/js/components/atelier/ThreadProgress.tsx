import type { ReactNode } from 'react';
import { ButtonMark } from '@/components/atelier/ButtonMark';
import type { ButtonMarkState } from '@/components/atelier/ButtonMark';
import { threadIndex, threadStops } from '@/lib/order-status';
import type { OrderStatus } from '@/lib/order-status';
import { cn } from '@/lib/utils';

/**
 * Order progress as buttons sewn onto a thread. Red thread joins the stops already reached.
 * `horizontal` is the compact row for a card; `vertical` lists each stop with its own line of detail.
 * Rejected and cancelled orders have no place on the thread, so nothing is drawn for them.
 */
export function ThreadProgress({
    status,
    fulfilment,
    orientation = 'horizontal',
    details,
    className,
}: {
    status: string;
    /** `delivery` ends at the customer's door instead of the shop's counter. */
    fulfilment?: string;
    orientation?: 'horizontal' | 'vertical';
    /** Vertical only: a line under each stop, keyed by status. */
    details?: Partial<Record<OrderStatus, ReactNode>>;
    className?: string;
}) {
    const here = threadIndex(status);

    if (here < 0) {
        return null;
    }

    const vertical = orientation === 'vertical';

    return (
        <ol
            aria-label="Order progress"
            className={cn(vertical ? 'grid' : 'grid grid-cols-7', className)}
        >
            {threadStops(fulfilment).map((stop, index) => {
                const state: ButtonMarkState =
                    index < here ? 'sewn' : index === here ? 'now' : 'todo';
                const reached = index <= here;
                const spoken =
                    state === 'sewn'
                        ? 'done'
                        : state === 'now'
                          ? 'current step'
                          : 'not yet';

                return (
                    <li
                        key={stop.status}
                        aria-current={state === 'now' ? 'step' : undefined}
                        className={cn(
                            'relative',
                            vertical
                                ? 'grid grid-cols-[2.5rem_1fr] gap-x-2.5 pb-5 last:pb-0'
                                : 'grid justify-items-center gap-2 text-center',
                            // the thread to the previous stop
                            vertical
                                ? 'before:absolute before:top-9 before:bottom-0.5 before:left-5 before:border-l-2 last:before:hidden'
                                : 'before:absolute before:top-4 before:right-1/2 before:w-full before:border-t-2 first:before:hidden',
                            vertical
                                ? index < here
                                    ? 'before:border-solid before:border-thread'
                                    : 'before:border-line before:border-dashed'
                                : reached
                                  ? 'before:border-solid before:border-thread'
                                  : 'before:border-line before:border-dashed',
                        )}
                    >
                        <ButtonMark
                            state={state}
                            className={cn(
                                'relative z-10',
                                vertical ? 'ml-0.5 size-9' : 'size-8',
                            )}
                        />
                        <div className={vertical ? 'min-w-0' : undefined}>
                            <span
                                className={cn(
                                    vertical
                                        ? 'block font-display text-lg leading-tight font-bold'
                                        : 'block text-[11px] leading-tight tracking-tight',
                                    state === 'todo'
                                        ? 'text-muted-foreground'
                                        : 'text-foreground',
                                    !vertical && state === 'now' && 'font-bold',
                                    !vertical &&
                                        state !== 'now' &&
                                        'sr-only font-semibold sm:not-sr-only',
                                )}
                            >
                                {vertical ? stop.label : stop.short}
                                <span className="sr-only"> ({spoken})</span>
                            </span>
                            {vertical && details?.[stop.status] && (
                                <span className="mt-0.5 block text-sm text-muted-foreground">
                                    {details[stop.status]}
                                </span>
                            )}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
