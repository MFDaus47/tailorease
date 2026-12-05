import { router, usePage } from '@inertiajs/react';
import {
    Plus,
    Scissors,
    ShoppingBag,
    Package,
    Bell,
    ChevronRight,
    ArrowRight,
    ShoppingCart,
    Activity,
    DollarSign,
} from 'lucide-react';
import { formatRM } from '@/lib/money';
import { orderNumber, orderTitle } from '@/lib/order-label';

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
    product: string;
    quantity: number;
    total: number;
    date: string;
    status: OrderStatus;
};

const STATUS_LABEL: Record<OrderStatus, string> = {
    pending: 'Pending Review',
    accepted: 'Accepted',
    deposit_paid: 'Deposit Paid',
    in_production: 'In Production',
    quality_check: 'Quality Check',
    ready: 'Ready',
    completed: 'Completed',
    rejected: 'Rejected',
    cancelled: 'Cancelled',
};

export default function CustomerDashboard({
    orders = [],
}: {
    orders?: Order[];
}) {
    const { auth } = usePage().props as { auth?: { user?: { name?: string } } };
    const name = auth?.user?.name?.split(' ')[0] ?? 'there';
    const recent = orders.slice(0, 4);
    const inProduction = orders.filter(
        (order) => order.status === 'in_production',
    ).length;
    const ready = orders.filter((order) => order.status === 'ready').length;
    const spent = orders
        .filter(
            (order) =>
                order.status !== 'rejected' && order.status !== 'cancelled',
        )
        .reduce((sum, order) => sum + Number(order.total || 0), 0);

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-bold text-foreground">
                        Hello, {name}
                    </h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        Here is what is happening with your orders.
                    </p>
                </div>
                <button
                    onClick={() => router.visit('/catalog')}
                    className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-indigo-700"
                >
                    <Plus size={16} /> Place New Order
                </button>
            </div>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[
                    {
                        label: 'Total Orders',
                        value: String(orders.length),
                        icon: <ShoppingCart size={18} />,
                    },
                    {
                        label: 'In Production',
                        value: String(inProduction),
                        icon: <Activity size={18} />,
                    },
                    {
                        label: 'Ready to Collect',
                        value: String(ready),
                        icon: <Package size={18} />,
                    },
                    {
                        label: 'Total Spent',
                        value: formatRM(spent),
                        icon: <DollarSign size={18} />,
                    },
                ].map((card) => (
                    <button
                        key={card.label}
                        onClick={() => router.visit('/my-orders')}
                        className="rounded-lg border border-border bg-card p-4 text-left hover:border-indigo-200"
                    >
                        <div className="flex items-center justify-between text-muted-foreground">
                            {card.icon}
                        </div>
                        <p className="mt-3 text-xs text-muted-foreground">
                            {card.label}
                        </p>
                        <p className="text-lg font-semibold text-foreground">
                            {card.value}
                        </p>
                    </button>
                ))}
            </div>

            <div className="rounded-lg border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border px-5 py-4">
                    <h2 className="text-sm font-semibold text-foreground">
                        Recent Orders
                    </h2>
                    <button
                        onClick={() => router.visit('/my-orders')}
                        className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                    >
                        View all <ChevronRight size={12} />
                    </button>
                </div>
                <div className="divide-y divide-border">
                    {recent.length === 0 && (
                        <p className="px-5 py-6 text-sm text-muted-foreground">
                            No orders yet.
                        </p>
                    )}
                    {recent.map((order) => (
                        <button
                            key={order.id}
                            onClick={() =>
                                router.visit(`/order-tracking/${order.id}`)
                            }
                            className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-muted/30"
                        >
                            <div className="flex items-center gap-3">
                                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50">
                                    <Scissors
                                        size={15}
                                        className="text-indigo-500"
                                    />
                                </div>
                                <div>
                                    <p className="text-sm font-medium text-foreground">
                                        {orderTitle(order)}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {orderNumber(order)} · {order.quantity}{' '}
                                        pcs · {order.date}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-4">
                                <p className="text-sm font-semibold text-foreground">
                                    {formatRM(order.total)}
                                </p>
                                <span className="text-xs text-muted-foreground">
                                    {STATUS_LABEL[order.status]}
                                </span>
                            </div>
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
                {[
                    {
                        icon: <ShoppingBag size={20} />,
                        label: 'Browse Catalog',
                        sub: 'Choose a product',
                        path: '/catalog',
                    },
                    {
                        icon: <Package size={20} />,
                        label: 'My Orders',
                        sub: 'Track every order',
                        path: '/my-orders',
                    },
                    {
                        icon: <Bell size={20} />,
                        label: 'Notifications',
                        sub: 'Status updates',
                        path: '/notifications',
                    },
                ].map((item) => (
                    <button
                        key={item.path}
                        onClick={() => router.visit(item.path)}
                        className="rounded-lg border border-border bg-card p-4 text-left hover:border-indigo-200"
                    >
                        <div className="mb-3 flex items-start justify-between">
                            {item.icon}
                            <ArrowRight
                                size={14}
                                className="text-muted-foreground"
                            />
                        </div>
                        <p className="text-sm font-semibold text-foreground">
                            {item.label}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            {item.sub}
                        </p>
                    </button>
                ))}
            </div>
        </div>
    );
}
