import { router, usePage } from '@inertiajs/react';
import { Check, Eye, Inbox, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import DesignPreview, {
    designFileGroups,
} from '@/components/orders/DesignPreview';
import { DueBadge } from '@/components/orders/order-ui';
import RejectOrderDialog from '@/components/orders/RejectOrderDialog';
import { Card } from '@/components/ui/card';
import { gsap, motionReduced, useGSAP } from '@/lib/gsap';
import { formatRM } from '@/lib/money';
import {
    activeSizes,
    matchesOrderQuery,
    orderNumber,
    orderTitle,
} from '@/lib/order-label';
import { ai } from '@/routes/orders';

type OrderItem = {
    product_name: string;
    sizes: Record<string, number>;
    total_quantity: number;
};

type Order = {
    id: string;
    number?: string | null;
    name?: string | null;
    customer: string;
    customerEmail: string;
    customerPhone?: string | null;
    organisation?: string | null;
    fulfilment?: 'pickup' | 'delivery';
    avatar: string;
    product: string;
    size: string;
    quantity: number;
    total: number;
    deposit: number;
    date: string;
    due_date: string | null;
    notes: string | null;
    hasDesign: boolean;
    designPreview?: string | null;
    designSheet?: boolean;
    designPrint?: string | null;
    designFront?: string | null;
    designBack?: string | null;
    designVector?: string | null;
    designLayout?: string | null;
    designPanels?: Array<{ id: string; label: string; path: string }> | null;
    items?: OrderItem[];
};

export default function IncomingOrders() {
    const { orders = [] } = usePage<{ orders: Order[] }>().props;
    const [search, setSearch] = useState('');
    const [rejectOpen, setRejectOpen] = useState(false);
    const [rejectTarget, setRejectTarget] = useState('');
    const [fees, setFees] = useState<Record<string, string>>({});
    const [feeErrors, setFeeErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState('');
    const root = useRef<HTMLDivElement>(null);
    const visible = useMemo(
        () => orders.filter((order) => matchesOrderQuery(order, search)),
        [orders, search],
    );

    useGSAP(
        () => {
            if (motionReduced()) {
                return;
            }

            gsap.from('[data-incoming-order]', {
                y: 8,
                opacity: 0,
                duration: 0.35,
                stagger: 0.04,
                ease: 'power2.out',
                clearProps: 'transform,opacity',
            });
        },
        { scope: root },
    );

    const accept = (order: Order) => {
        const id = order.id;
        const fee = fees[id]?.trim();
        setBusy(id);
        router.post(
            `/incoming/${encodeURIComponent(id)}/accept`,
            order.fulfilment === 'delivery' && fee ? { delivery_fee: fee } : {},
            {
                preserveScroll: true,
                onError: (errors) =>
                    setFeeErrors((current) => ({
                        ...current,
                        [id]: errors.delivery_fee ?? '',
                    })),
                onFinish: () => setBusy(''),
            },
        );
    };

    const confirmReject = (reason: string, notes: string) => {
        if (!rejectTarget) {
            return;
        }

        setBusy(rejectTarget);
        router.post(
            `/incoming/${encodeURIComponent(rejectTarget)}/reject`,
            { reason, notes },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setRejectOpen(false);
                    setRejectTarget('');
                },
                onFinish: () => setBusy(''),
            },
        );
    };

    return (
        <div ref={root} className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="page-title">New orders</h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        Check the sizes and artwork, then accept or reject. The
                        customer is told either way.
                    </p>
                </div>
                <label className="w-full max-w-xs text-xs text-muted-foreground">
                    Search
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Order number, name or customer"
                        className="mt-1 min-h-11 w-full rounded-md border border-input bg-[var(--field)] px-3 text-sm text-foreground"
                    />
                </label>
            </div>

            {visible.length === 0 ? (
                <Card className="py-16 text-center">
                    <Inbox
                        size={32}
                        className="mx-auto mb-3 text-muted-foreground"
                    />
                    <p className="text-sm font-medium text-muted-foreground">
                        {orders.length === 0
                            ? 'No pending orders'
                            : 'No orders match that search'}
                    </p>
                </Card>
            ) : (
                <div className="space-y-4">
                    {visible.map((order) => {
                        const items = order.items?.length
                            ? order.items
                            : [
                                  {
                                      product_name: order.product,
                                      sizes: {},
                                      total_quantity: order.quantity,
                                  },
                              ];

                        return (
                            <Card
                                key={order.id}
                                data-incoming-order
                                className="gap-0 p-5"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                        <p className="font-mono text-xs text-muted-foreground">
                                            {orderNumber(order)}
                                        </p>
                                        <h2 className="mt-1 text-base font-semibold text-foreground">
                                            {orderTitle(order)}
                                        </h2>
                                        <p className="text-sm text-foreground">
                                            {order.customer}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {order.customerEmail} · {order.date}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-lg font-semibold text-foreground">
                                            {formatRM(order.total)}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            Deposit {formatRM(order.deposit)}
                                        </p>
                                    </div>
                                </div>

                                <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                                    <span className="text-muted-foreground">
                                        Needed by
                                    </span>
                                    <DueBadge
                                        due={order.due_date}
                                        status="pending"
                                    />
                                </p>

                                <div className="mt-3 space-y-2">
                                    {items.map((item, index) => {
                                        const sizes = activeSizes(item.sizes);

                                        return (
                                            <div
                                                key={`${item.product_name}-${index}`}
                                                className="rounded-lg bg-muted px-3 py-2"
                                            >
                                                <p className="text-sm font-medium text-foreground">
                                                    {item.product_name} ·{' '}
                                                    {item.total_quantity} pcs
                                                </p>
                                                {sizes.length > 0 && (
                                                    <p className="mt-1 text-xs text-muted-foreground">
                                                        {sizes
                                                            .map(
                                                                ({
                                                                    size,
                                                                    qty,
                                                                }) =>
                                                                    `${size} ×${qty}`,
                                                            )
                                                            .join(', ')}
                                                    </p>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>

                                {order.notes && (
                                    <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                                        {order.notes}
                                    </p>
                                )}

                                {order.hasDesign && order.designPreview && (
                                    <div className="mt-3 max-w-xs">
                                        <DesignPreview
                                            src={order.designPreview}
                                            sheet={order.designSheet}
                                            label={`${orderNumber(order)} design`}
                                            groups={designFileGroups(
                                                order,
                                                ai.url(order.id),
                                            )}
                                        />
                                    </div>
                                )}

                                <div className="mt-4 flex flex-wrap items-center gap-3">
                                    {order.fulfilment === 'delivery' && (
                                        <label className="text-xs text-muted-foreground">
                                            Delivery fee (RM)
                                            <input
                                                type="number"
                                                min="0"
                                                max="1000"
                                                step="0.01"
                                                inputMode="decimal"
                                                value={fees[order.id] ?? ''}
                                                onChange={(event) =>
                                                    setFees((current) => ({
                                                        ...current,
                                                        [order.id]:
                                                            event.target.value,
                                                    }))
                                                }
                                                className="mt-1 block min-h-11 w-28 rounded-md border border-input bg-[var(--field)] px-3 text-sm text-foreground"
                                            />
                                            {feeErrors[order.id] && (
                                                <span
                                                    role="alert"
                                                    className="mt-1 block text-destructive"
                                                >
                                                    {feeErrors[order.id]}
                                                </span>
                                            )}
                                        </label>
                                    )}
                                    <button
                                        type="button"
                                        disabled={busy === order.id}
                                        onClick={() => accept(order)}
                                        className="flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                                    >
                                        <Check size={14} />{' '}
                                        {busy === order.id
                                            ? 'Accepting…'
                                            : 'Accept'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setRejectTarget(order.id);
                                            setRejectOpen(true);
                                        }}
                                        className="btn-secondary"
                                    >
                                        <X size={14} /> Reject
                                    </button>
                                    <button
                                        onClick={() =>
                                            router.visit(
                                                `/order-tracking/${encodeURIComponent(order.id)}`,
                                            )
                                        }
                                        className="ml-auto flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground underline"
                                    >
                                        <Eye size={13} /> View details
                                    </button>
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            <RejectOrderDialog
                key={rejectTarget || 'reject'}
                open={rejectOpen}
                busy={busy !== '' && busy === rejectTarget}
                onClose={() => {
                    setRejectOpen(false);
                    setRejectTarget('');
                }}
                onConfirm={confirmReject}
            />
        </div>
    );
}
