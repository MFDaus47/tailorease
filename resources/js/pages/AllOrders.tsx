import { router, usePage } from '@inertiajs/react';
import { Calendar, Download, Eye, Image, Search, X } from 'lucide-react';
import { useState } from 'react';
import { Pagination } from '@/components/orders/Pagination';
import { Card } from '@/components/ui/card';
import type { OrderListFilters, PageInfo } from '@/lib/list-filters';
import { listQuery, useListFilters } from '@/lib/list-filters';
import { formatRM } from '@/lib/money';
import { orderNumber } from '@/lib/order-label';

type OrderStatus =
    | 'pending'
    | 'accepted'
    | 'deposit_paid'
    | 'in_production'
    | 'quality_check'
    | 'ready'
    | 'completed'
    | 'rejected'
    | 'cancelled';

type Order = {
    id: string;
    number?: string | null;
    name?: string | null;
    customer: string;
    customerEmail: string;
    avatar: string;
    product: string;
    productId?: string;
    size: string;
    quantity: number;
    total: number;
    deposit: number;
    remaining?: number;
    status: OrderStatus;
    date: string;
    deliveryDate: string;
    notes: string | null;
    hasDesign: boolean;
};

type AllOrdersPageProps = {
    orders: Order[];
    pagination: PageInfo;
    filters: OrderListFilters;
};

// The deposit moves an order when its payment is verified, so there is no step from accepted here.
const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
    pending: 'accepted',
    deposit_paid: 'in_production',
    in_production: 'quality_check',
    quality_check: 'ready',
    ready: 'completed',
};

const STATUS_CONFIG: Record<
    OrderStatus,
    { label: string; color: string; bg: string; dot: string }
> = {
    pending: {
        label: 'Pending Review',
        color: 'text-amber-700',
        bg: 'bg-amber-50 border border-amber-200',
        dot: 'bg-amber-500',
    },
    accepted: {
        label: 'Accepted',
        color: 'text-blue-700',
        bg: 'bg-blue-50 border border-blue-200',
        dot: 'bg-blue-500',
    },
    deposit_paid: {
        label: 'Deposit Paid',
        color: 'text-indigo-700',
        bg: 'bg-indigo-50 border border-indigo-200',
        dot: 'bg-indigo-500',
    },
    in_production: {
        label: 'In Production',
        color: 'text-violet-700',
        bg: 'bg-violet-50 border border-violet-200',
        dot: 'bg-violet-500',
    },
    quality_check: {
        label: 'Quality Check',
        color: 'text-cyan-700',
        bg: 'bg-cyan-50 border border-cyan-200',
        dot: 'bg-cyan-500',
    },
    ready: {
        label: 'Ready for Collection',
        color: 'text-emerald-700',
        bg: 'bg-emerald-50 border border-emerald-200',
        dot: 'bg-emerald-500',
    },
    completed: {
        label: 'Completed',
        color: 'text-slate-700',
        bg: 'bg-slate-100 border border-slate-200',
        dot: 'bg-slate-500',
    },
    rejected: {
        label: 'Rejected',
        color: 'text-red-700',
        bg: 'bg-red-50 border border-red-200',
        dot: 'bg-red-500',
    },
    cancelled: {
        label: 'Cancelled',
        color: 'text-zinc-600',
        bg: 'bg-zinc-100 border border-zinc-300',
        dot: 'bg-zinc-400',
    },
};

function AvatarBadge({
    initials,
    color = 'violet',
}: {
    initials: string;
    color?: string;
}) {
    const colors: Record<string, string> = {
        indigo: 'bg-indigo-100 text-indigo-700',
        violet: 'bg-violet-100 text-violet-700',
        emerald: 'bg-emerald-100 text-emerald-700',
        amber: 'bg-amber-100 text-amber-700',
    };

    return (
        <div
            className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ${colors[color] || colors.violet}`}
        >
            {initials}
        </div>
    );
}

function StatusBadge({ status }: { status: OrderStatus }) {
    const cfg = STATUS_CONFIG[status];

    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${cfg.color} ${cfg.bg}`}
        >
            <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
            {cfg.label}
        </span>
    );
}

function formatDate(date: string) {
    return new Date(`${date}T00:00:00`).toLocaleDateString('en-MY', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

function formatFullDate(date: string) {
    return new Date(`${date}T00:00:00`).toLocaleDateString('en-MY', {
        weekday: 'short',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
    });
}

function urgencyMeta(
    dateStr: string | null,
): { label: string; color: string; bg: string; border: string } | null {
    if (!dateStr) {
        return null;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const due = new Date(`${dateStr}T00:00:00`);
    due.setHours(0, 0, 0, 0);

    const days = Math.round((due.getTime() - today.getTime()) / 86400000);

    if (days < 0) {
        return {
            label: 'Overdue',
            color: 'text-red-700',
            bg: 'bg-red-50',
            border: 'border-red-300',
        };
    }

    if (days <= 7) {
        return {
            label: `${days}d left`,
            color: 'text-red-600',
            bg: 'bg-red-50',
            border: 'border-red-200',
        };
    }

    if (days <= 14) {
        return {
            label: `${days}d left`,
            color: 'text-amber-700',
            bg: 'bg-amber-50',
            border: 'border-amber-200',
        };
    }

    return {
        label: `${days}d left`,
        color: 'text-emerald-700',
        bg: 'bg-emerald-50',
        border: 'border-emerald-200',
    };
}

function exportCsv(filters: OrderListFilters) {
    const query = new URLSearchParams(listQuery(filters)).toString();
    window.location.href = `/all-orders/export${query ? `?${query}` : ''}`;
}

export default function AllOrders() {
    const {
        orders = [],
        pagination,
        filters: serverFilters,
    } = usePage<AllOrdersPageProps>().props;
    const { filters, change, goToPage } = useListFilters(
        '/all-orders',
        serverFilters,
    );
    const [selected, setSelected] = useState<Order | null>(null);
    // Read once when the page opens; the days left do not need to tick while it is open.
    const [now] = useState(() => Date.now());
    const [updatingId, setUpdatingId] = useState<string | null>(null);
    const [overrideReason, setOverrideReason] = useState('');
    const [overrideAsked, setOverrideAsked] = useState('');

    const filtered = orders;

    const updateStatus = (status: OrderStatus) => {
        if (!selected) {
            return;
        }

        setUpdatingId(selected.id);

        router.post(
            `/all-orders/${encodeURIComponent(selected.id)}/status`,
            { status, override_reason: overrideReason },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setOverrideReason('');
                    setOverrideAsked('');
                    setSelected((current) =>
                        current ? { ...current, status } : current,
                    );
                    setUpdatingId(null);
                },
                onError: (errors) => {
                    setOverrideAsked(errors.override_reason ?? '');
                    setUpdatingId(null);
                },
            },
        );
    };

    return (
        <div className="space-y-5">
            <div className="flex items-center justify-between gap-4">
                <div>
                    <h1 className="text-xl font-bold text-foreground">
                        All Orders
                    </h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        Manage and monitor every customer order from the
                        database.
                    </p>
                </div>
                <button
                    onClick={() => exportCsv(filters)}
                    className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                    <Download size={14} /> Export
                </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
                <div className="relative max-w-sm min-w-48 flex-1">
                    <Search
                        size={14}
                        className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                        value={filters.search}
                        onChange={(e) => change({ search: e.target.value })}
                        placeholder="Search by order, customer, product..."
                        className="w-full rounded-lg border border-border bg-card py-2 pr-4 pl-9 text-sm transition-all focus:border-indigo-300 focus:outline-none"
                    />
                </div>
                <select
                    value={filters.status}
                    onChange={(e) => change({ status: e.target.value })}
                    className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none"
                >
                    <option value="">All Status</option>
                    {Object.entries(STATUS_CONFIG).map(([key, value]) => (
                        <option key={key} value={key}>
                            {value.label}
                        </option>
                    ))}
                </select>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    From
                    <input
                        type="date"
                        value={filters.from}
                        max={filters.to || undefined}
                        onChange={(e) => change({ from: e.target.value })}
                        className="rounded-lg border border-border bg-card px-2 py-2 text-sm text-foreground focus:outline-none"
                    />
                </label>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    To
                    <input
                        type="date"
                        value={filters.to}
                        min={filters.from || undefined}
                        onChange={(e) => change({ to: e.target.value })}
                        className="rounded-lg border border-border bg-card px-2 py-2 text-sm text-foreground focus:outline-none"
                    />
                </label>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    Due by
                    <input
                        type="date"
                        value={filters.due_before}
                        onChange={(e) => change({ due_before: e.target.value })}
                        className="rounded-lg border border-border bg-card px-2 py-2 text-sm text-foreground focus:outline-none"
                    />
                </label>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
                <Card
                    className={`${selected ? 'lg:col-span-3' : 'lg:col-span-5'} overflow-hidden`}
                >
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-border">
                                    {[
                                        'Order',
                                        'Customer',
                                        'Product',
                                        'Total',
                                        'Order Date',
                                        'Due Date',
                                        'Status',
                                        '',
                                    ].map((header) => (
                                        <th
                                            key={header}
                                            className="px-5 py-3 text-left text-xs font-semibold tracking-wide whitespace-nowrap text-muted-foreground uppercase"
                                        >
                                            {header}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {filtered.map((order) => {
                                    const urgency = urgencyMeta(
                                        order.deliveryDate,
                                    );

                                    return (
                                        <tr
                                            key={order.id}
                                            onClick={() => setSelected(order)}
                                            className={`cursor-pointer transition-colors ${selected?.id === order.id ? 'bg-indigo-50/60' : 'hover:bg-muted/30'}`}
                                        >
                                            <td className="px-5 py-3.5 whitespace-nowrap">
                                                <p className="font-semibold text-indigo-600">
                                                    {orderNumber(order)}
                                                </p>
                                                {order.name && (
                                                    <p className="text-xs text-muted-foreground">
                                                        {order.name}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <div className="flex items-center gap-2">
                                                    <AvatarBadge
                                                        initials={order.avatar}
                                                    />
                                                    <div className="min-w-0">
                                                        <p className="truncate font-medium text-foreground">
                                                            {order.customer}
                                                        </p>
                                                        <p className="truncate text-xs text-muted-foreground">
                                                            {
                                                                order.customerEmail
                                                            }
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5 text-foreground">
                                                {order.product}
                                            </td>
                                            <td className="px-5 py-3.5 font-semibold whitespace-nowrap">
                                                {formatRM(order.total)}
                                            </td>
                                            <td className="px-5 py-3.5 whitespace-nowrap text-muted-foreground">
                                                {formatDate(order.date)}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <div className="flex flex-col gap-0.5">
                                                    <span className="text-xs font-semibold whitespace-nowrap text-foreground">
                                                        {formatDate(
                                                            order.deliveryDate,
                                                        )}
                                                    </span>
                                                    {urgency && (
                                                        <span
                                                            className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-semibold ${urgency.color} ${urgency.bg}`}
                                                        >
                                                            {urgency.label}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <StatusBadge
                                                    status={order.status}
                                                />
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        router.visit(
                                                            `/order-tracking/${encodeURIComponent(order.id)}`,
                                                        );
                                                    }}
                                                    className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 transition-colors hover:text-indigo-700"
                                                >
                                                    <Eye size={13} /> View
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {filtered.length === 0 && (
                        <div className="py-16 text-center">
                            <p className="text-sm font-medium text-muted-foreground">
                                No orders found
                            </p>
                        </div>
                    )}
                    <Pagination info={pagination} onPage={goToPage} />
                </Card>

                {selected && (
                    <Card className="space-y-4 p-5 lg:col-span-2">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-foreground">
                                Order Details
                            </h3>
                            <button
                                onClick={() => setSelected(null)}
                                className="rounded-lg p-1 text-muted-foreground transition-colors hover:bg-muted"
                            >
                                <X size={14} />
                            </button>
                        </div>

                        <div className="flex items-center gap-3 border-b border-border pb-4">
                            <AvatarBadge
                                initials={selected.avatar}
                                color="violet"
                            />
                            <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-foreground">
                                    {selected.customer}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                    {selected.customerEmail}
                                </p>
                            </div>
                        </div>

                        {(() => {
                            const urgency = urgencyMeta(selected.deliveryDate);
                            const daysLeft = Math.max(
                                0,
                                Math.round(
                                    (new Date(
                                        `${selected.deliveryDate}T00:00:00`,
                                    ).getTime() -
                                        now) /
                                        86400000,
                                ),
                            );

                            return (
                                <div
                                    className={`overflow-hidden rounded-xl border-2 ${urgency ? urgency.border : 'border-border'}`}
                                >
                                    <div
                                        className={`flex items-center gap-3 px-3.5 py-2.5 ${urgency ? urgency.bg : 'bg-muted/30'}`}
                                    >
                                        <Calendar
                                            size={16}
                                            className={
                                                urgency
                                                    ? urgency.color
                                                    : 'text-muted-foreground'
                                            }
                                        />
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                                                Due Date
                                            </p>
                                            <p
                                                className={`mt-0.5 text-sm font-bold ${urgency ? urgency.color : 'text-foreground'}`}
                                            >
                                                {formatFullDate(
                                                    selected.deliveryDate,
                                                )}
                                            </p>
                                        </div>
                                        <div
                                            className={`rounded-lg px-2.5 py-1.5 text-center ${urgency ? `${urgency.bg} border ${urgency.border}` : ''}`}
                                        >
                                            <p
                                                className={`text-xl leading-none font-black ${urgency ? urgency.color : 'text-foreground'}`}
                                            >
                                                {daysLeft}
                                            </p>
                                            <p
                                                className={`text-xs font-semibold ${urgency ? urgency.color : 'text-muted-foreground'}`}
                                            >
                                                days
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}

                        <div className="space-y-2 text-sm">
                            {[
                                ['Order', orderNumber(selected)],
                                ...(selected.name
                                    ? [
                                          ['Name', selected.name] as [
                                              string,
                                              string,
                                          ],
                                      ]
                                    : []),
                                ['Product', selected.product],
                                ['Size', selected.size],
                                ['Quantity', `×${selected.quantity}`],
                                ['Total', formatRM(selected.total)],
                                ['Deposit', formatRM(selected.deposit)],
                                [
                                    'Remaining',
                                    formatRM(
                                        selected.remaining ??
                                            selected.total - selected.deposit,
                                    ),
                                ],
                                ['Order Date', formatDate(selected.date)],
                            ].map(([label, value]) => (
                                <div
                                    key={label}
                                    className="flex justify-between gap-4"
                                >
                                    <span className="text-muted-foreground">
                                        {label}
                                    </span>
                                    <span className="text-right font-medium text-foreground">
                                        {value}
                                    </span>
                                </div>
                            ))}
                        </div>

                        <div className="flex items-center justify-between gap-3">
                            <StatusBadge status={selected.status} />
                            {selected.hasDesign && (
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                                    <Image size={14} /> Design attached
                                </span>
                            )}
                        </div>

                        {selected.notes && (
                            <div className="rounded-lg bg-muted p-3">
                                <p className="mb-1 text-xs font-semibold text-foreground">
                                    Customer Notes
                                </p>
                                <p className="text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground">
                                    {selected.notes}
                                </p>
                            </div>
                        )}

                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-foreground">
                                Status
                            </label>
                            <select
                                value={
                                    NEXT_STATUS[selected.status] ??
                                    selected.status
                                }
                                onChange={(e) =>
                                    updateStatus(e.target.value as OrderStatus)
                                }
                                className="w-full rounded-lg border border-border bg-muted px-3 py-2 text-sm text-foreground focus:outline-none"
                            >
                                <option value={selected.status}>
                                    {STATUS_CONFIG[selected.status].label}
                                </option>
                                {NEXT_STATUS[selected.status] && (
                                    <option
                                        value={NEXT_STATUS[selected.status]}
                                    >
                                        {
                                            STATUS_CONFIG[
                                                NEXT_STATUS[selected.status]!
                                            ].label
                                        }
                                    </option>
                                )}
                            </select>
                        </div>

                        {selected.status === 'accepted' && (
                            <p className="text-xs text-muted-foreground">
                                This order moves to Deposit Paid when you verify
                                the customer's deposit payment on the order
                                page.
                            </p>
                        )}

                        {overrideAsked && (
                            <div className="space-y-1.5">
                                <p className="text-xs text-red-700">
                                    {overrideAsked}
                                </p>
                                <input
                                    value={overrideReason}
                                    onChange={(e) =>
                                        setOverrideReason(e.target.value)
                                    }
                                    placeholder="Reason for completing without full payment"
                                    maxLength={255}
                                    className="w-full rounded-lg border border-border bg-muted px-3 py-2 text-sm focus:outline-none"
                                />
                            </div>
                        )}

                        <button
                            onClick={() => {
                                const next = NEXT_STATUS[selected.status];

                                if (next) {
                                    updateStatus(next);
                                }
                            }}
                            disabled={
                                updatingId === selected.id ||
                                !NEXT_STATUS[selected.status]
                            }
                            className="w-full rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {updatingId === selected.id
                                ? 'Updating...'
                                : 'Update Status'}
                        </button>
                    </Card>
                )}
            </div>
        </div>
    );
}
