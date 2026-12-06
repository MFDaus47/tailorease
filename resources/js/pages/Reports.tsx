import { router, usePage } from '@inertiajs/react';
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
import { formatMytDate } from '@/lib/datetime';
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

function Card({
    children,
    className = '',
}: {
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <div className={`rounded-lg border border-border bg-card ${className}`}>
            {children}
        </div>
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
    const chartData = months.map((row) => ({
        ...row,
        label: `${row.month} ${row.year}`,
    }));
    const funnelMax = Math.max(1, ...funnel.map((step) => step.count));
    const topValue = Math.max(1, ...products.map((product) => product.value));

    return (
        <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div>
                    <h1 className="page-title">Reports</h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        {formatMytDate(range.from)} to {formatMytDate(range.to)}{' '}
                        · Malaysian time · orders are counted by the day they
                        were placed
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
                                aria-pressed={active === key}
                                className={`min-h-11 rounded-md px-3 ${active === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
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
                            className="min-h-11 rounded-md border border-input bg-[var(--field)] px-2 text-sm text-foreground"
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
                            className="min-h-11 rounded-md border border-input bg-[var(--field)] px-2 text-sm text-foreground"
                        />
                    </label>
                </div>
            </div>

            <p className="text-lg leading-snug">
                {formatMytDate(range.from)} to {formatMytDate(range.to)}:{' '}
                <strong className="font-mono">
                    {formatRM(totals.orderValue)}
                </strong>{' '}
                ordered,{' '}
                <strong className="font-mono">
                    {formatRM(totals.collected)}
                </strong>{' '}
                collected,{' '}
                <strong className="font-mono">
                    {formatRM(totals.outstanding)}
                </strong>{' '}
                still owed. {totals.orders} orders placed, {totals.completed}{' '}
                completed
                {totals.avgLeadDays === null
                    ? '.'
                    : `, average lead time ${totals.avgLeadDays} days.`}
            </p>
            <p className="-mt-3 text-sm text-muted-foreground">
                Order value is orders the tailor accepted, up to completed;
                pending, rejected and cancelled orders are left out. Collected
                is verified payments dated in this range. Outstanding is what
                those orders still owe. {finished} of {totals.orders} orders
                have finished.
            </p>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <Card className="p-5 lg:col-span-2">
                    <h2 className="mb-4 text-base font-semibold text-foreground">
                        Is cash keeping up with orders?
                    </h2>
                    <ResponsiveContainer width="100%" height={260}>
                        <BarChart
                            data={chartData}
                            margin={{ top: 0, right: 0, left: 0, bottom: 0 }}
                            barGap={4}
                        >
                            <CartesianGrid
                                strokeDasharray="3 3"
                                stroke="var(--border)"
                                vertical={false}
                            />
                            <XAxis
                                dataKey="label"
                                tick={{
                                    fontSize: 12,
                                    fill: 'var(--muted-foreground)',
                                }}
                                axisLine={false}
                                tickLine={false}
                            />
                            <YAxis
                                tick={{
                                    fontSize: 12,
                                    fill: 'var(--muted-foreground)',
                                }}
                                axisLine={false}
                                tickLine={false}
                                tickFormatter={(v) => formatRM(Number(v))}
                                width={84}
                            />
                            <Tooltip
                                contentStyle={{
                                    fontSize: 12,
                                    borderRadius: 6,
                                    border: '1px solid var(--border)',
                                    background: 'var(--card)',
                                    color: 'var(--foreground)',
                                }}
                                formatter={(value) =>
                                    formatRM(Number(value ?? 0))
                                }
                            />
                            <Legend wrapperStyle={{ fontSize: 12 }} />
                            <Bar
                                dataKey="orderValue"
                                fill="var(--primary)"
                                radius={[4, 4, 0, 0]}
                                name="Order value"
                            />
                            <Bar
                                dataKey="collected"
                                fill="var(--muted-foreground)"
                                radius={[4, 4, 0, 0]}
                                name="Collected"
                            />
                        </BarChart>
                    </ResponsiveContainer>
                    <p className="mt-2 text-xs text-muted-foreground">
                        The table below has the same figures.
                    </p>
                </Card>

                <Card className="p-5">
                    <h2 className="mb-1 text-base font-semibold text-foreground">
                        Where are this period&apos;s orders now?
                    </h2>
                    <p className="mb-4 text-xs text-muted-foreground">
                        Orders placed in this range. Grey bars are finished.
                    </p>
                    <div className="space-y-2.5">
                        {funnel.map((step) => (
                            <div key={step.status}>
                                <div className="mb-1 flex items-center justify-between text-xs">
                                    <span className="text-foreground">
                                        {STATUS_LABELS[step.status] ??
                                            step.status}
                                    </span>
                                    <span className="font-mono font-semibold text-foreground">
                                        {step.count}
                                    </span>
                                </div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                    <div
                                        className={`h-full rounded-full ${['completed', 'rejected', 'cancelled'].includes(step.status) ? 'bg-muted-foreground/50' : 'bg-primary'}`}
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
                <h2 className="mb-1 text-base font-semibold text-foreground">
                    Which products bring in the most?
                </h2>
                <p className="mb-4 text-xs text-muted-foreground">
                    On accepted orders, by value. Units are shirts.
                </p>
                {products.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                        No accepted orders in this range.
                    </p>
                )}
                <div className="space-y-3">
                    {products.map((product) => (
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
                                    className="h-full rounded-full bg-primary"
                                    style={{
                                        width: `${(product.value / topValue) * 100}%`,
                                    }}
                                />
                            </div>
                        </div>
                    ))}
                </div>
            </Card>

            <Card className="p-5">
                <h2 className="mb-4 text-base font-semibold text-foreground">
                    Month by month
                </h2>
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
                                    <td className="py-3 whitespace-nowrap text-done">
                                        {formatRM(row.collected)}
                                    </td>
                                    <td className="py-3 whitespace-nowrap text-you">
                                        {formatRM(row.outstanding)}
                                    </td>
                                    <td className="py-3 text-foreground">
                                        {row.orders}
                                    </td>
                                    <td className="py-3 text-done">
                                        {row.completed}
                                    </td>
                                    <td className="py-3 text-late">
                                        {row.rejected}
                                    </td>
                                    <td className="py-3 text-muted-foreground">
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
