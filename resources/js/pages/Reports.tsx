import { router, usePage } from '@inertiajs/react';
import {
    DollarSign,
    ShoppingCart,
    CheckCircle,
    ArrowUpRight,
    ArrowDownRight,
    Wallet,
    Hourglass,
    Timer,
} from 'lucide-react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Legend,
    Tooltip,
    ResponsiveContainer,
} from 'recharts';
import { formatRM } from '@/lib/money';

type MonthRow = {
    key: string;
    month: string;
    year: number;
    orders: number;
    completed: number;
    rejected: number;
    cancelled: number;
    orderValue: number;
    collected: number;
    outstanding: number;
};
type Product = { name: string; units: number; orders: number; value: number };
type ReportProps = {
    range: { from: string; to: string };
    months: MonthRow[];
    totals: {
        orders: number;
        orderValue: number;
        collected: number;
        outstanding: number;
        completed: number;
        rejected: number;
        cancelled: number;
        avgLeadDays: number | null;
    };
    funnel: { status: string; count: number }[];
    products: Product[];
};

const PRESETS: Record<string, { label: string; months: number }> = {
    '1m': { label: 'This month', months: 1 },
    '3m': { label: '3 months', months: 3 },
    '6m': { label: '6 months', months: 6 },
    '1y': { label: '12 months', months: 12 },
};

const STATUS_LABELS: Record<string, string> = {
    pending: 'Pending',
    accepted: 'Accepted',
    deposit_paid: 'Deposit paid',
    in_production: 'In production',
    quality_check: 'Quality check',
    ready: 'Ready',
    completed: 'Completed',
    rejected: 'Rejected',
    cancelled: 'Cancelled',
};

/** The first day of the month `back` months before the shop's today, as YYYY-MM-DD. */
function presetFrom(today: string, back: number): string {
    const [year, month] = today.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1 - back, 1));

    return date.toISOString().slice(0, 10);
}

const PIE_COLORS = ['#4F46E5', '#7C3AED', '#06B6D4', '#22C55E', '#F59E0B'];

function Card({
    children,
    className = '',
}: {
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <div
            className={`rounded-xl border border-border bg-card shadow-sm ${className}`}
        >
            {children}
        </div>
    );
}

function KpiCard({
    label,
    value,
    delta,
    icon,
    color = 'indigo',
    trend,
}: {
    label: string;
    value: string;
    delta?: string;
    icon: React.ReactNode;
    color?: string;
    trend?: 'up' | 'down';
}) {
    const colors: Record<string, string> = {
        indigo: 'bg-indigo-50 text-indigo-600',
        green: 'bg-emerald-50 text-emerald-600',
        amber: 'bg-amber-50 text-amber-600',
        violet: 'bg-violet-50 text-violet-600',
    };

    return (
        <Card className="p-5">
            <div className="flex items-start justify-between">
                <div>
                    <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {label}
                    </p>
                    <p className="mt-1.5 text-2xl leading-tight font-bold text-foreground">
                        {value}
                    </p>
                    {delta && (
                        <p
                            className={`mt-1.5 flex items-center gap-1 text-xs font-medium ${trend === 'down' ? 'text-red-600' : 'text-emerald-600'}`}
                        >
                            {trend === 'down' ? (
                                <ArrowDownRight size={11} />
                            ) : (
                                <ArrowUpRight size={11} />
                            )}
                            {delta}
                        </p>
                    )}
                </div>
                <div className={`rounded-lg p-2.5 ${colors[color]}`}>
                    {icon}
                </div>
            </div>
        </Card>
    );
}

export default function Reports({
    range,
    months,
    totals,
    funnel,
    products,
}: ReportProps) {
    const { shop } = usePage().props as unknown as {
        shop: { today: string };
    };
    const go = (from: string, to: string) =>
        router.get('/reports', { from, to }, { preserveScroll: true });
    const active = Object.entries(PRESETS).find(
        ([, preset]) =>
            range.to === shop.today &&
            range.from === presetFrom(shop.today, preset.months - 1),
    )?.[0];
    const finished = totals.completed + totals.rejected + totals.cancelled;
    const completionRate =
        totals.orders > 0
            ? ((totals.completed / totals.orders) * 100).toFixed(1)
            : '0.0';
    const funnelMax = Math.max(1, ...funnel.map((step) => step.count));
    const topValue = Math.max(1, ...products.map((product) => product.value));

    return (
        <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div>
                    <h1 className="text-xl font-bold text-foreground">
                        Reports & Analytics
                    </h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        {range.from} to {range.to} · Malaysian time · orders are
                        counted by the day they were placed
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex rounded-lg border border-border bg-card p-0.5 text-xs font-medium">
                        {Object.entries(PRESETS).map(([key, preset]) => (
                            <button
                                key={key}
                                onClick={() =>
                                    go(
                                        presetFrom(
                                            shop.today,
                                            preset.months - 1,
                                        ),
                                        shop.today,
                                    )
                                }
                                className={`rounded-md px-3 py-1.5 transition-all ${active === key ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                            >
                                {preset.label}
                            </button>
                        ))}
                    </div>
                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        From
                        <input
                            type="date"
                            value={range.from}
                            max={range.to}
                            onChange={(event) =>
                                event.target.value &&
                                go(event.target.value, range.to)
                            }
                            className="rounded-lg border border-border bg-card px-2 py-1.5 text-sm text-foreground"
                        />
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        To
                        <input
                            type="date"
                            value={range.to}
                            min={range.from}
                            onChange={(event) =>
                                event.target.value &&
                                go(range.from, event.target.value)
                            }
                            className="rounded-lg border border-border bg-card px-2 py-1.5 text-sm text-foreground"
                        />
                    </label>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
                <KpiCard
                    label="Order value"
                    value={formatRM(totals.orderValue)}
                    icon={<DollarSign size={18} />}
                    color="indigo"
                />
                <KpiCard
                    label="Collected"
                    value={formatRM(totals.collected)}
                    icon={<Wallet size={18} />}
                    color="green"
                />
                <KpiCard
                    label="Outstanding"
                    value={formatRM(totals.outstanding)}
                    icon={<Hourglass size={18} />}
                    color="amber"
                />
                <KpiCard
                    label="Orders placed"
                    value={String(totals.orders)}
                    icon={<ShoppingCart size={18} />}
                    color="violet"
                />
                <KpiCard
                    label="Completed"
                    value={`${completionRate}%`}
                    delta={
                        totals.rejected + totals.cancelled > 0
                            ? `${totals.rejected} rejected, ${totals.cancelled} cancelled`
                            : undefined
                    }
                    trend="down"
                    icon={<CheckCircle size={18} />}
                    color="green"
                />
                <KpiCard
                    label="Average lead time"
                    value={
                        totals.avgLeadDays === null
                            ? '—'
                            : `${totals.avgLeadDays} days`
                    }
                    icon={<Timer size={18} />}
                    color="indigo"
                />
            </div>
            <p className="-mt-3 text-xs text-muted-foreground">
                Order value is orders the tailor accepted, up to completed;
                pending, rejected and cancelled orders are left out. Collected
                is verified payments dated in this range. Outstanding is what
                those orders still owe. {finished} of {totals.orders} orders
                have finished.
            </p>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <Card className="p-5 lg:col-span-2">
                    <h3 className="mb-4 text-sm font-semibold text-foreground">
                        Order value and cash collected, by month
                    </h3>
                    <ResponsiveContainer width="100%" height={260}>
                        <BarChart
                            data={months}
                            margin={{ top: 0, right: 0, left: -20, bottom: 0 }}
                            barGap={4}
                        >
                            <CartesianGrid
                                strokeDasharray="3 3"
                                stroke="rgba(15,23,42,0.06)"
                                vertical={false}
                            />
                            <XAxis
                                dataKey="month"
                                tick={{ fontSize: 11, fill: '#64748B' }}
                                axisLine={false}
                                tickLine={false}
                            />
                            <YAxis
                                tick={{ fontSize: 11, fill: '#64748B' }}
                                axisLine={false}
                                tickLine={false}
                                tickFormatter={(v) =>
                                    `RM${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`
                                }
                            />
                            <Tooltip
                                contentStyle={{
                                    fontSize: 12,
                                    borderRadius: 8,
                                    border: '1px solid rgba(15,23,42,0.08)',
                                }}
                                formatter={(value) =>
                                    formatRM(Number(value ?? 0))
                                }
                            />
                            <Legend wrapperStyle={{ fontSize: 12 }} />
                            <Bar
                                dataKey="orderValue"
                                fill="#4F46E5"
                                radius={[4, 4, 0, 0]}
                                name="Order value"
                            />
                            <Bar
                                dataKey="collected"
                                fill="#22C55E"
                                radius={[4, 4, 0, 0]}
                                name="Collected"
                            />
                        </BarChart>
                    </ResponsiveContainer>
                </Card>

                <Card className="p-5">
                    <h3 className="mb-1 text-sm font-semibold text-foreground">
                        Where orders are now
                    </h3>
                    <p className="mb-4 text-xs text-muted-foreground">
                        Orders placed in this range, by status
                    </p>
                    <div className="space-y-2.5">
                        {funnel.map((step) => (
                            <div key={step.status}>
                                <div className="mb-1 flex items-center justify-between text-xs">
                                    <span className="text-foreground">
                                        {STATUS_LABELS[step.status] ??
                                            step.status}
                                    </span>
                                    <span className="font-semibold text-foreground">
                                        {step.count}
                                    </span>
                                </div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                    <div
                                        className="h-full rounded-full bg-indigo-500"
                                        style={{
                                            width: `${(step.count / funnelMax) * 100}%`,
                                        }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>

            <Card className="p-5">
                <h3 className="mb-1 text-sm font-semibold text-foreground">
                    Products
                </h3>
                <p className="mb-4 text-xs text-muted-foreground">
                    On accepted orders, by value. Units are shirts.
                </p>
                {products.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                        No accepted orders in this range.
                    </p>
                )}
                <div className="space-y-3">
                    {products.map((product, i) => (
                        <div key={product.name}>
                            <div className="mb-1 flex items-center justify-between gap-3">
                                <span className="text-xs font-medium text-foreground">
                                    {product.name}
                                </span>
                                <span className="text-right text-xs text-muted-foreground">
                                    <span className="font-semibold text-foreground">
                                        {formatRM(product.value)}
                                    </span>{' '}
                                    · {product.units} units · {product.orders}{' '}
                                    {product.orders === 1 ? 'order' : 'orders'}
                                </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                <div
                                    className="h-full rounded-full"
                                    style={{
                                        width: `${(product.value / topValue) * 100}%`,
                                        background:
                                            PIE_COLORS[i % PIE_COLORS.length],
                                    }}
                                />
                            </div>
                        </div>
                    ))}
                </div>
            </Card>

            <Card className="p-5">
                <h3 className="mb-4 text-sm font-semibold text-foreground">
                    Monthly breakdown
                </h3>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border">
                                {[
                                    'Month',
                                    'Order value',
                                    'Collected',
                                    'Outstanding',
                                    'Orders',
                                    'Completed',
                                    'Rejected',
                                    'Cancelled',
                                ].map((h) => (
                                    <th
                                        key={h}
                                        className="pb-3 text-left text-xs font-semibold tracking-wide whitespace-nowrap text-muted-foreground uppercase"
                                    >
                                        {h}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {months.map((row) => (
                                <tr
                                    key={row.key}
                                    className="transition-colors hover:bg-muted/30"
                                >
                                    <td className="py-3 font-semibold whitespace-nowrap text-foreground">
                                        {row.month} {row.year}
                                    </td>
                                    <td className="py-3 whitespace-nowrap text-foreground">
                                        {formatRM(row.orderValue)}
                                    </td>
                                    <td className="py-3 whitespace-nowrap text-emerald-600">
                                        {formatRM(row.collected)}
                                    </td>
                                    <td className="py-3 whitespace-nowrap text-amber-600">
                                        {formatRM(row.outstanding)}
                                    </td>
                                    <td className="py-3 text-foreground">
                                        {row.orders}
                                    </td>
                                    <td className="py-3 text-emerald-600">
                                        {row.completed}
                                    </td>
                                    <td className="py-3 text-red-500">
                                        {row.rejected}
                                    </td>
                                    <td className="py-3 text-zinc-500">
                                        {row.cancelled}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>
        </div>
    );
}
