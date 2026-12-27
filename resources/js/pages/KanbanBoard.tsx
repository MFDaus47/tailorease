import { router, usePage } from '@inertiajs/react';
import { Archive, ChevronRight, Image } from 'lucide-react';
import { useState } from 'react';
import { DueBadge } from '@/components/orders/order-ui';
import { formatRM } from '@/lib/money';
import { orderNumber, orderTitle } from '@/lib/order-label';

type OrderStatus =
    | 'accepted'
    | 'deposit_paid'
    | 'in_production'
    | 'quality_check'
    | 'ready';

type Order = {
    id: string;
    number?: string | null;
    name?: string | null;
    customer: string;
    avatar: string;
    product: string;
    size: string;
    total: number;
    owed: number;
    due_date: string | null;
    status: OrderStatus;
    hasDesign: boolean;
    changeRequest: 'pending' | 'awaiting_customer' | null;
};

const COLUMNS: {
    key: OrderStatus;
    label: string;
    next: OrderStatus | 'completed' | null;
    action: string;
}[] = [
    { key: 'accepted', label: 'Accepted', next: null, action: '' },
    {
        key: 'deposit_paid',
        label: 'Deposit Paid',
        next: 'in_production',
        action: 'Start production',
    },
    {
        key: 'in_production',
        label: 'In Production',
        next: 'quality_check',
        action: 'Send to check',
    },
    {
        key: 'quality_check',
        label: 'Quality Check',
        next: 'ready',
        action: 'Mark ready',
    },
    { key: 'ready', label: 'Ready', next: 'completed', action: 'Complete' },
];

export default function KanbanBoard({ orders = [] }: { orders?: Order[] }) {
    const page = usePage<{ orders?: Order[] }>();
    const boardOrders = orders.length ? orders : (page.props.orders ?? []);

    // Set when completing an order that is not fully paid: the tailor must say why.
    const [asking, setAsking] = useState<{
        id: string;
        message: string;
    } | null>(null);
    const [reason, setReason] = useState('');

    const moveForward = (order: Order, next: OrderStatus | 'completed') => {
        router.post(
            `/all-orders/${encodeURIComponent(order.id)}/status`,
            {
                status: next,
                override_reason: asking?.id === order.id ? reason : '',
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setAsking(null);
                    setReason('');
                },
                onError: (errors) =>
                    setAsking(
                        errors.override_reason
                            ? { id: order.id, message: errors.override_reason }
                            : null,
                    ),
            },
        );
    };

    return (
        <div className="space-y-5">
            <div>
                <h1 className="page-title">Production Board</h1>
                <p className="mt-0.5 text-sm text-muted-foreground">
                    Move an order only to the next stage. Completed orders leave
                    this board.
                </p>
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {COLUMNS.map((column) => {
                    const columnOrders = boardOrders.filter(
                        (order) => order.status === column.key,
                    );

                    return (
                        <div key={column.key} className="min-w-0">
                            <div className="flex items-center justify-between rounded-t-lg border border-band bg-band px-3 py-2.5 text-band-foreground">
                                <span className="text-sm font-bold">
                                    {column.label}
                                </span>
                                <span className="rounded-full bg-band-foreground px-2 py-0.5 text-xs font-bold text-band">
                                    {columnOrders.length}
                                </span>
                            </div>
                            <div className="min-h-80 space-y-2 rounded-b-lg border-x border-b border-border bg-muted/30 p-2">
                                {columnOrders.map((order) => (
                                    <div
                                        key={order.id}
                                        className="rounded-lg border border-border bg-card p-3"
                                    >
                                        <div className="mb-2 flex items-center justify-between">
                                            <button
                                                onClick={() =>
                                                    router.visit(
                                                        `/order-tracking/${order.id}`,
                                                    )
                                                }
                                                className="min-h-11 min-w-0 text-left text-sm font-bold break-words text-foreground underline"
                                            >
                                                {orderTitle(order)}
                                            </button>
                                            {order.hasDesign && (
                                                <Image
                                                    size={11}
                                                    className="text-muted-foreground"
                                                />
                                            )}
                                        </div>
                                        <p className="mb-2 text-xs break-words text-muted-foreground">
                                            {orderNumber(order)} ·{' '}
                                            {order.customer}
                                        </p>
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-semibold text-foreground">
                                                {formatRM(order.total)}
                                            </span>
                                            <span className="text-xs text-muted-foreground">
                                                {order.size}
                                            </span>
                                        </div>
                                        <div className="mt-2 flex items-center justify-between text-xs">
                                            <DueBadge
                                                due={order.due_date}
                                                status={order.status}
                                            />
                                            {order.owed > 0 && (
                                                <span className="font-mono">
                                                    Owes {formatRM(order.owed)}
                                                </span>
                                            )}
                                        </div>
                                        {column.key === 'accepted' && (
                                            <p className="mt-2 text-[11px] text-muted-foreground">
                                                Moves on when the deposit is
                                                verified.
                                            </p>
                                        )}
                                        {asking?.id === order.id && (
                                            <div className="mt-2 space-y-1.5">
                                                <p className="text-[11px] text-red-700">
                                                    {asking.message}
                                                </p>
                                                <input
                                                    value={reason}
                                                    onChange={(event) =>
                                                        setReason(
                                                            event.target.value,
                                                        )
                                                    }
                                                    placeholder="Reason to complete anyway"
                                                    maxLength={255}
                                                    className="w-full rounded-md border border-input bg-[var(--field)] px-2 py-1.5 text-xs focus:outline-none"
                                                />
                                            </div>
                                        )}
                                        {order.changeRequest && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    router.visit(
                                                        `/order-tracking/${order.id}`,
                                                    )
                                                }
                                                className={`mt-2 min-h-11 w-full rounded-md px-2 text-xs font-semibold ${order.changeRequest === 'pending' ? 'bg-you-bg text-you' : 'bg-shop-bg text-shop'}`}
                                            >
                                                {order.changeRequest ===
                                                'pending'
                                                    ? 'Change requested. Answer it'
                                                    : 'Waiting for the customer on a change'}
                                            </button>
                                        )}
                                        {column.next &&
                                            !(
                                                order.changeRequest &&
                                                (column.next ===
                                                    'in_production' ||
                                                    column.next ===
                                                        'quality_check')
                                            ) && (
                                                <button
                                                    onClick={() =>
                                                        moveForward(
                                                            order,
                                                            column.next as
                                                                | OrderStatus
                                                                | 'completed',
                                                        )
                                                    }
                                                    className="mt-2 flex min-h-11 w-full items-center justify-center gap-1 rounded-md border border-input text-xs font-medium"
                                                >
                                                    {column.action}{' '}
                                                    <ChevronRight size={11} />
                                                </button>
                                            )}
                                    </div>
                                ))}
                                {columnOrders.length === 0 && (
                                    <div className="flex flex-col items-center justify-center py-8 text-center">
                                        <Archive
                                            size={14}
                                            className="mb-2 text-muted-foreground"
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            No orders
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
