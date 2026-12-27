import { Link } from '@inertiajs/react';
import { BigFigure } from '@/components/atelier/BigFigure';
import { ButtonMark } from '@/components/atelier/ButtonMark';
import { Garment3D } from '@/components/atelier/Garment3D';
import { ThreadProgress } from '@/components/atelier/ThreadProgress';
import { garmentFor } from '@/lib/garments';
import { formatRM } from '@/lib/money';
import { orderCopy } from '@/lib/order-copy';
import type { CopyOrder } from '@/lib/order-copy';
import {
    STATUS_LABEL,
    THREAD,
    madeFraction,
    payNow,
    threadIndex,
    waitingOn,
} from '@/lib/order-status';
import type { OrderStatus } from '@/lib/order-status';

export type StageOrder = CopyOrder & {
    status: OrderStatus;
    total: number;
    modelPath?: string | null;
};

/**
 * The customer's view of one order under the lamp: the garment made as far as it has got, one sentence about
 * where it stands, what to pay, and the thread with the time each stop was reached.
 */
export function OrderStage({
    order,
    reachedAt,
}: {
    order: StageOrder;
    /** The time each status was reached, already formatted. */
    reachedAt: Partial<Record<OrderStatus, string>>;
}) {
    const copy = orderCopy(order);
    // A delivery order is never collected, so "ready" reads differently for it.
    const delivery =
        order.status === 'ready' && order.fulfilment === 'delivery';
    const text = !delivery
        ? waitingOn(order.status, 'customer').text
        : order.dispatchedAt
          ? 'On its way to you'
          : order.owed > 0
            ? 'Pay the balance'
            : 'Waiting for the shop to send it';
    const pay = payNow(order);
    const garment = garmentFor(order.modelPath, order.product);
    const step = threadIndex(order.status);
    const building = step >= 0 && step < THREAD.length - 1;
    // This page is the order, so "Open order" would only link to itself.
    const action =
        copy.action?.label === 'Open order' ? undefined : copy.action;

    return (
        <section
            aria-label="Where your order is"
            className="dark after:border-line/40 relative overflow-hidden rounded-[2rem] bg-stage texture-lamp text-foreground after:pointer-events-none after:absolute after:inset-2.5 after:rounded-[1.5rem] after:border after:border-dashed"
        >
            <div className="grid lg:grid-cols-[1fr_1.1fr]">
                <div className="relative min-h-[300px] lg:min-h-[520px]">
                    <div
                        aria-hidden
                        className="absolute inset-0 motion-lamp bg-[radial-gradient(ellipse_70%_55%_at_50%_42%,rgba(255,224,168,0.2),transparent_70%)]"
                    />
                    <span
                        aria-hidden
                        className="border-line absolute inset-x-[20%] bottom-[7%] h-[9%] rounded-[50%] border border-dashed"
                    />
                    <Garment3D
                        model={garment.model}
                        poster={garment.poster}
                        colour={garment.colour}
                        mode={building ? 'build' : 'sway'}
                        progress={madeFraction(order.status)}
                        zoom={1.1}
                        label={`${order.product}, shown as far as it has been made`}
                        className="absolute inset-0"
                    />
                </div>

                <div className="flex flex-col justify-center gap-6 p-6 sm:p-10 lg:pl-4">
                    <div className="space-y-3">
                        <h2 className="font-display text-[clamp(2rem,4vw,3.2rem)] leading-[1.05] font-bold tracking-tight text-balance">
                            {text}
                        </h2>
                        <p className="max-w-[36ch] text-lg text-muted-foreground">
                            {copy.say}
                        </p>
                    </div>

                    {pay > 0 && (
                        <BigFigure
                            amount={pay}
                            stitch
                            caption={`${order.status === 'ready' ? 'balance' : 'deposit'} to pay now · total ${formatRM(order.total)}`}
                        />
                    )}

                    {action && (
                        <div>
                            <Link
                                href={action.href}
                                className="inline-flex min-h-14 items-center gap-3 rounded-full bg-primary px-8 text-base font-semibold text-primary-foreground shadow-[0_10px_24px_rgba(var(--shade),0.45)] transition-transform hover:-translate-y-0.5"
                            >
                                <ButtonMark className="size-6" />
                                {action.label}
                            </Link>
                        </div>
                    )}

                    {step >= 0 && (
                        <div>
                            <h3 className="mb-4 font-display text-xl font-bold">
                                Where it is{' '}
                                <small className="font-sans text-sm font-normal text-muted-foreground">
                                    {STATUS_LABEL[order.status]}, step{' '}
                                    {step + 1} of {THREAD.length}
                                </small>
                            </h3>
                            <ThreadProgress
                                status={order.status}
                                orientation="vertical"
                                details={reachedAt}
                            />
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}
