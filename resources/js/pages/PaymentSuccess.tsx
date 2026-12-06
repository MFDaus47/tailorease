import { router } from '@inertiajs/react';
import { formatRM } from '@/lib/money';
import { orderNumber, orderTitle } from '@/lib/order-label';

type Order = {
    id: string;
    number?: string | null;
    name?: string | null;
    product: string;
};

export default function PaymentSuccess({
    order,
    payment,
}: {
    order: Order;
    payment?: {
        kind?: string | null;
        amount?: number | null;
        status?: string | null;
    };
}) {
    // Only a payment CHIP confirmed is already verified; the others wait for the tailor.
    const paid = payment?.status === 'verified';
    const kind = payment?.kind === 'balance' ? 'Balance' : 'Deposit';
    const amount = Number(payment?.amount ?? 0);

    return (
        <div className="max-w-lg space-y-4 py-8">
            <h1 className="page-title">
                {paid ? 'Payment received' : 'Payment sent for verification'}
            </h1>
            <p className="text-sm text-muted-foreground">
                {paid
                    ? `Your ${kind.toLowerCase()} of ${formatRM(amount)} for ${orderNumber(order)} was paid online. Nothing more to do.`
                    : `Your ${kind.toLowerCase()} of ${formatRM(amount)} for ${orderNumber(order)} is waiting for the tailor. They check the money arrived and confirm it here. You will get a notification.`}
            </p>
            <div className="space-y-2 rounded-lg border border-border bg-card p-4 text-sm">
                <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Order</span>
                    <span className="font-medium">{orderNumber(order)}</span>
                </div>
                <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Title</span>
                    <span className="text-right font-medium">
                        {orderTitle(order)}
                    </span>
                </div>
                <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Amount</span>
                    <span className="font-medium">{formatRM(amount)}</span>
                </div>
            </div>
            <div className="flex gap-3">
                <button
                    onClick={() => router.visit(`/order-tracking/${order.id}`)}
                    className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"
                >
                    View order
                </button>
                <button
                    onClick={() => router.visit('/dashboard')}
                    className="rounded-lg border border-border px-4 py-2.5 text-sm"
                >
                    Dashboard
                </button>
            </div>
        </div>
    );
}
