import { usePage } from '@inertiajs/react';
import { GarmentShot } from '@/components/atelier/GarmentShot';
import { SwatchCard } from '@/components/atelier/SwatchCard';
import { formatMytDate } from '@/lib/datetime';
import { garmentFor } from '@/lib/garments';
import { formatRM } from '@/lib/money';
import { orderNumber, orderPreviewSrc, orderTitle } from '@/lib/order-label';
import {
    STATUS_LABEL,
    WHO_CLASS,
    dueInfo,
    isFinished,
    payNow,
    waitingChip,
    waitingOn,
} from '@/lib/order-status';
import type { OrderStatus, Standing } from '@/lib/order-status';

export type SwatchOrder = Standing & {
    id: string;
    number?: string | null;
    name?: string | null;
    product: string;
    quantity: number;
    total: number;
    deposit: number;
    paid: number;
    owed: number;
    due_date: string | null;
    status: OrderStatus;
    /** The 3D model of the order's product. */
    modelPath?: string | null;
    designPreview?: string | null;
    designVectorRaster?: string | null;
    designColor?: string | null;
    /** True when the preview is a studio print sheet: front and back on top, sleeves below. */
    designSheet?: boolean;
    /** True when a background pattern is printed on the sleeves. */
    designPatternedSleeves?: boolean;
};

/**
 * An order as a card: a still of the 3D garment, with the artwork on the shirt when there is a design.
 * Below that: what it is, when it is due, what to pay and who it is waiting on. The whole card opens the order.
 */
export function OrderSwatch({
    order,
    tilt = 0,
}: {
    order: SwatchOrder;
    tilt?: number;
}) {
    const today = (usePage().props as { shop: { today: string } }).shop.today;
    const { who } = waitingOn(order, 'customer');
    const due = dueInfo(order.due_date, order.status, today);
    const pay = payNow(order);
    const stillOwed =
        !['rejected', 'cancelled'].includes(order.status) && order.owed > 0;
    const garment = garmentFor(order.modelPath, order.product);
    const designUrl = orderPreviewSrc(order);
    const colour = designUrl
        ? (order.designColor ?? '#ffffff')
        : garment.colour;

    return (
        <SwatchCard
            media={
                <GarmentShot
                    modelPath={order.modelPath}
                    product={order.product}
                    colour={colour}
                    designUrl={designUrl}
                    sheet={Boolean(order.designSheet)}
                    patternedSleeves={order.designPatternedSleeves}
                    label={`${orderTitle(order)} garment`}
                />
            }
            tilt={tilt}
            href={`/order-tracking/${order.id}`}
            className="h-full"
        >
            <p className="font-mono text-[13px] text-muted-foreground">
                {orderNumber(order)} · {STATUS_LABEL[order.status]}
            </p>
            <h3 className="mt-1 font-display text-[22px] leading-[1.15] font-bold text-balance">
                {orderTitle(order)}
            </h3>
            <p className="mt-1.5 text-sm text-muted-foreground">
                {order.quantity} {order.quantity === 1 ? 'piece' : 'pieces'}
                {order.due_date && !isFinished(order.status) && (
                    <>
                        {' · due '}
                        {formatMytDate(order.due_date)}
                        {due && (
                            <span
                                className={
                                    due.tone === 'late'
                                        ? 'font-semibold text-late'
                                        : undefined
                                }
                            >
                                , {due.label.toLowerCase()}
                            </span>
                        )}
                    </>
                )}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
                {(pay > 0 || stillOwed) && (
                    <span className="flex items-baseline gap-1.5">
                        <span className="text-sm text-muted-foreground">
                            {pay > 0 ? 'Pay' : 'Left to pay'}
                        </span>
                        <b className="font-display text-[26px] leading-none font-bold">
                            {formatRM(pay > 0 ? pay : order.owed)}
                        </b>
                    </span>
                )}
                <span
                    className={`inline-flex items-center rounded-full px-3 py-1 text-[13px] font-semibold ${WHO_CLASS[who]}`}
                >
                    {waitingChip(order.status, who)}
                </span>
            </div>
        </SwatchCard>
    );
}
