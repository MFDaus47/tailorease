import { Link, usePage } from '@inertiajs/react';
import { Download } from 'lucide-react';
import { DueBadge, StatusPill } from '@/components/orders/order-ui';
import { Pagination } from '@/components/orders/Pagination';
import { Card } from '@/components/ui/card';
import type { OrderListFilters, PageInfo } from '@/lib/list-filters';
import { listQuery, useListFilters } from '@/lib/list-filters';
import { formatRM } from '@/lib/money';
import { orderNumber, orderTitle } from '@/lib/order-label';
import { FLOW, STATUS_LABEL } from '@/lib/order-status';
import type { OrderStatus } from '@/lib/order-status';

type Order = {
    id: string;
    number?: string | null;
    name?: string | null;
    customer: string;
    product: string;
    quantity: number;
    total: number;
    owed: number;
    status: OrderStatus;
    date: string;
    due_date: string | null;
};

type Props = {
    orders: Order[];
    pagination: PageInfo;
    filters: OrderListFilters;
};

const FIELD =
    'min-h-11 rounded-md border border-input bg-[var(--field)] px-3 text-sm text-foreground';

function exportCsv(filters: OrderListFilters) {
    const query = new URLSearchParams(listQuery(filters)).toString();
    window.location.href = `/all-orders/export${query ? `?${query}` : ''}`;
}

export default function AllOrders() {
    const {
        orders = [],
        pagination,
        filters: serverFilters,
    } = usePage<Props>().props;
    const { filters, change, goToPage } = useListFilters(
        '/all-orders',
        serverFilters,
    );
    const filtering = Object.values(filters).some((value) => value !== '');

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="page-title">All orders</h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        Open an order to move it on, record a payment or message
                        the customer.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => exportCsv(filters)}
                    className="flex min-h-11 items-center gap-2 rounded-md border border-input px-4 text-sm font-medium"
                >
                    <Download size={14} /> Export CSV
                </button>
            </div>

            <div className="flex flex-wrap items-end gap-3">
                <label className="max-w-sm min-w-48 flex-1 text-xs text-muted-foreground">
                    Search
                    <input
                        type="search"
                        value={filters.search}
                        onChange={(e) => change({ search: e.target.value })}
                        placeholder="Order number, customer or product"
                        className={`${FIELD} mt-1 w-full`}
                    />
                </label>
                <label className="text-xs text-muted-foreground">
                    Status
                    <select
                        value={filters.status}
                        onChange={(e) => change({ status: e.target.value })}
                        className={`${FIELD} mt-1 block`}
                    >
                        <option value="">Every status</option>
                        <option value="active">Active (not finished)</option>
                        {[...FLOW, 'rejected', 'cancelled'].map((key) => (
                            <option key={key} value={key}>
                                {STATUS_LABEL[key as OrderStatus]}
                            </option>
                        ))}
                    </select>
                </label>
                <label className="text-xs text-muted-foreground">
                    Ordered from
                    <input
                        type="date"
                        value={filters.from}
                        max={filters.to || undefined}
                        onChange={(e) => change({ from: e.target.value })}
                        className={`${FIELD} mt-1 block`}
                    />
                </label>
                <label className="text-xs text-muted-foreground">
                    Ordered to
                    <input
                        type="date"
                        value={filters.to}
                        min={filters.from || undefined}
                        onChange={(e) => change({ to: e.target.value })}
                        className={`${FIELD} mt-1 block`}
                    />
                </label>
                <label className="text-xs text-muted-foreground">
                    Due by
                    <input
                        type="date"
                        value={filters.due_before}
                        onChange={(e) => change({ due_before: e.target.value })}
                        className={`${FIELD} mt-1 block`}
                    />
                </label>
            </div>

            <Card className="gap-0 overflow-hidden py-0 pt-[3px]">
                {orders.length === 0 ? (
                    <p className="p-8 text-center text-sm text-muted-foreground">
                        {filtering
                            ? 'No orders match these filters. Clear a filter to see more.'
                            : 'No orders yet. They appear here as customers place them.'}
                    </p>
                ) : (
                    <>
                        <ul className="divide-y divide-border md:hidden">
                            {orders.map((order) => (
                                <li key={order.id}>
                                    <Link
                                        href={`/order-tracking/${order.id}`}
                                        className="flex flex-col gap-2 p-4"
                                    >
                                        <span className="font-mono text-xs text-muted-foreground">
                                            {orderNumber(order)}
                                        </span>
                                        <span className="font-semibold">
                                            {orderTitle(order)}
                                        </span>
                                        <span className="text-sm text-muted-foreground">
                                            {order.customer} · {order.quantity}{' '}
                                            pcs · {formatRM(order.total)}
                                        </span>
                                        <span className="flex flex-wrap items-center gap-3 text-sm">
                                            <StatusPill
                                                status={order.status}
                                                role="tailor"
                                            />
                                            <DueBadge
                                                due={order.due_date}
                                                status={order.status}
                                            />
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                        <div className="hidden overflow-x-auto md:block">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-border text-left text-xs tracking-wide text-muted-foreground uppercase">
                                        <th className="px-4 py-3">Order</th>
                                        <th className="px-4 py-3">Customer</th>
                                        <th className="px-4 py-3 text-right">
                                            Total
                                        </th>
                                        <th className="px-4 py-3 text-right">
                                            Still owed
                                        </th>
                                        <th className="px-4 py-3">Due</th>
                                        <th className="px-4 py-3">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {orders.map((order) => (
                                        <tr key={order.id}>
                                            <td className="px-4 py-3">
                                                <Link
                                                    href={`/order-tracking/${order.id}`}
                                                    className="block min-h-11 content-center"
                                                >
                                                    <span className="block font-mono text-xs text-muted-foreground">
                                                        {orderNumber(order)}
                                                    </span>
                                                    <span className="font-semibold underline">
                                                        {orderTitle(order)}
                                                    </span>
                                                </Link>
                                            </td>
                                            <td className="px-4 py-3">
                                                {order.customer}
                                                <span className="block text-xs text-muted-foreground">
                                                    {order.quantity} pcs
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono">
                                                {formatRM(order.total)}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono">
                                                {order.owed > 0
                                                    ? formatRM(order.owed)
                                                    : '—'}
                                            </td>
                                            <td className="px-4 py-3">
                                                <DueBadge
                                                    due={order.due_date}
                                                    status={order.status}
                                                />
                                            </td>
                                            <td className="px-4 py-3">
                                                <StatusPill
                                                    status={order.status}
                                                    role="tailor"
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <Pagination info={pagination} onPage={goToPage} />
                    </>
                )}
            </Card>
        </div>
    );
}
