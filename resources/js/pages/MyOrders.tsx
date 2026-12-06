import { Link, usePage } from '@inertiajs/react';
import { Plus, Search } from 'lucide-react';
import { OrderSwatch } from '@/components/atelier/OrderSwatch';
import type { SwatchOrder } from '@/components/atelier/OrderSwatch';
import { Pagination } from '@/components/orders/Pagination';
import type { OrderListFilters, PageInfo } from '@/lib/list-filters';
import { useListFilters } from '@/lib/list-filters';
import { STATUS_LABEL } from '@/lib/order-status';

export default function MyOrders() {
    const {
        orders = [],
        pagination,
        filters: serverFilters,
        auth,
    } = usePage<{
        orders?: SwatchOrder[];
        pagination: PageInfo;
        filters: OrderListFilters;
        auth: { user: { role: string } };
    }>().props;
    const { filters, change, goToPage } = useListFilters(
        '/my-orders',
        serverFilters,
    );
    const isCustomer = auth.user.role === 'customer';
    const filtering = filters.search !== '' || filters.status !== '';

    return (
        <div className="space-y-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-2xl">
                    <h1 className="font-display text-[clamp(2.6rem,6vw,4.6rem)] leading-[1] font-bold tracking-tight">
                        Your orders.
                    </h1>
                    <p className="mt-4 text-lg text-muted-foreground">
                        Every order you have placed, and who each one is waiting
                        on.
                    </p>
                </div>
                {isCustomer && (
                    <Link
                        href="/catalog"
                        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-transform hover:-translate-y-px md:hidden"
                    >
                        <Plus size={16} aria-hidden /> New order
                    </Link>
                )}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative sm:max-w-xs sm:flex-1">
                    <label htmlFor="orders-search" className="sr-only">
                        Search orders
                    </label>
                    <Search
                        size={15}
                        aria-hidden
                        className="absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                        id="orders-search"
                        value={filters.search}
                        onChange={(e) => change({ search: e.target.value })}
                        placeholder="Search by number or name"
                        className="min-h-11 w-full rounded-full border border-input bg-card pr-4 pl-10 text-sm"
                    />
                </div>
                <label className="sr-only" htmlFor="orders-status">
                    Filter by status
                </label>
                <select
                    id="orders-status"
                    value={filters.status}
                    onChange={(e) => change({ status: e.target.value })}
                    className="min-h-11 rounded-full border border-input bg-card px-5 text-sm"
                >
                    <option value="">All statuses</option>
                    {Object.entries(STATUS_LABEL).map(([k, label]) => (
                        <option key={k} value={k}>
                            {label}
                        </option>
                    ))}
                </select>
            </div>

            {orders.length === 0 ? (
                <div className="border-line/60 rounded-3xl border border-dashed bg-card p-10 text-center">
                    <p className="font-display text-2xl font-bold">
                        {filtering
                            ? 'No order matches that'
                            : 'You have not placed an order yet'}
                    </p>
                    <p className="mt-2 text-muted-foreground">
                        {filtering
                            ? 'Clear the search or pick All statuses.'
                            : isCustomer
                              ? 'Pick a cut, enter your sizes and send it to the shop.'
                              : 'Customers’ orders are under All orders.'}
                    </p>
                    {!filtering && isCustomer && (
                        <Link
                            href="/catalog"
                            className="mt-6 inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground"
                        >
                            Choose a cut
                        </Link>
                    )}
                </div>
            ) : (
                <>
                    <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                        {orders.map((order, index) => (
                            <li key={order.id}>
                                <OrderSwatch
                                    order={order}
                                    tilt={index % 2 === 0 ? -0.5 : 0.6}
                                />
                            </li>
                        ))}
                    </ul>
                    <Pagination info={pagination} onPage={goToPage} />
                </>
            )}
        </div>
    );
}
