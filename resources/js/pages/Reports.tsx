import { Link, router, usePage } from '@inertiajs/react';
import { Download, Inbox } from 'lucide-react';
import { useState } from 'react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Legend,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { formatMytDate } from '@/lib/datetime';
import { formatRM } from '@/lib/money';
import { STATUS_LABEL } from '@/lib/order-status';
import type { OrderStatus } from '@/lib/order-status';
import { allOrders, incoming, reports } from '@/routes';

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
    funnel: { status: OrderStatus; count: number }[];
    products: Product[];
};

const PRESETS: Record<string, { label: string; months: number }> = {
    '1m': { label: 'This month', months: 1 },
    '3m': { label: '3 months', months: 3 },
    '6m': { label: '6 months', months: 6 },
    '1y': { label: '12 months', months: 12 },
};

/** Orders the shop has accepted: their value is what the money tiles add up. */
const VALUE_STATUSES: OrderStatus[] = [
    'accepted',
    'deposit_paid',
    'in_production',
    'quality_check',
    'ready',
    'completed',
];
const IN_PROGRESS: OrderStatus[] = [
    'pending',
    'accepted',
    'deposit_paid',
    'in_production',
    'quality_check',
    'ready',
];
const FINISHED: OrderStatus[] = ['completed', 'rejected', 'cancelled'];

const FIELD =
    'min-h-11 rounded-md border border-input bg-[var(--field)] px-2 text-sm text-foreground';

/** The first day of the month `back` months before the shop's today, as YYYY-MM-DD. */
function presetFrom(today: string, back: number): string {
    const [year, month] = today.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1 - back, 1));

    return date.toISOString().slice(0, 10);
}

/** RM 1,800 on a chart axis becomes RM 1.8k, so the labels stay narrow on a phone. */
function axisRM(value: number): string {
    return value >= 1000 ? `RM ${+(value / 1000).toFixed(2)}k` : `RM ${value}`;
}

/** A zero in a table is noise; a dash lets the real figures stand out. */
function figure(value: number, money = false): string {
    if (value === 0) {
        return '–';
    }

    return money ? formatRM(value) : String(value);
}

/** The month table plus a totals row, as a CSV the tailor can open in a spreadsheet. */
function downloadCsv(
    range: ReportProps['range'],
    months: MonthRow[],
    totals: ReportProps['totals'],
) {
    const rm = (value: number) => value.toFixed(2);
    const rows = [
        'Month,Order value (RM),Collected (RM),Outstanding (RM),Orders,Completed,Rejected,Cancelled',
        ...months.map((row) =>
            [
                `${row.month} ${row.year}`,
                rm(row.orderValue),
                rm(row.collected),
                rm(row.outstanding),
                row.orders,
                row.completed,
                row.rejected,
                row.cancelled,
            ].join(','),
        ),
        [
            'Total',
            rm(totals.orderValue),
            rm(totals.collected),
            rm(totals.outstanding),
            totals.orders,
            totals.completed,
            totals.rejected,
            totals.cancelled,
        ].join(','),
    ];
    const url = URL.createObjectURL(
        new Blob([rows.join('\r\n')], { type: 'text/csv' }),
    );
    const link = document.createElement('a');

    link.href = url;
    link.download = `report-${range.from}-to-${range.to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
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

function Tile({
    label,
    value,
    tone = 'text-foreground',
    children,
}: {
    label: string;
    value: string;
    tone?: string;
    children: React.ReactNode;
}) {
    return (
        <Card className="p-4">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {label}
            </p>
            <p
                className={`mt-1 font-mono text-xl font-semibold sm:text-2xl ${tone}`}
            >
                {value}
            </p>
            <div className="mt-1.5 text-xs text-muted-foreground">
                {children}
            </div>
        </Card>
    );
}

function Section({
    title,
    hint,
    children,
    className = '',
}: {
    title: string;
    hint?: React.ReactNode;
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <Card className={`p-5 ${className}`}>
            <h2 className="text-base font-semibold text-foreground">{title}</h2>
            {hint && (
                <p className="mt-0.5 mb-4 text-xs text-muted-foreground">
                    {hint}
                </p>
            )}
            {!hint && <div className="mb-4" />}
            {children}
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
    const { shop, errors } = usePage().props as unknown as {
        shop: { today: string };
        errors: Record<string, string>;
    };
    const [loading, setLoading] = useState(false);
    const go = (from: string, to: string) =>
        router.get(
            reports().url,
            { from, to },
            {
                preserveScroll: true,
                onStart: () => setLoading(true),
                onFinish: () => setLoading(false),
            },
        );
    const active = Object.entries(PRESETS).find(
        ([, preset]) =>
            range.to === shop.today &&
            range.from === presetFrom(shop.today, preset.months - 1),
    )?.[0];

    const count = (status: OrderStatus) =>
        funnel.find((step) => step.status === status)?.count ?? 0;
    const acceptedOrders = VALUE_STATUSES.reduce(
        (sum, status) => sum + count(status),
        0,
    );
    const waiting = count('pending');
    const averageOrder =
        acceptedOrders > 0 ? totals.orderValue / acceptedOrders : null;
    const paidShare =
        totals.orderValue > 0
            ? Math.min(
                  100,
                  Math.max(
                      0,
                      Math.round(
                          ((totals.orderValue - totals.outstanding) /
                              totals.orderValue) *
                              100,
                      ),
                  ),
              )
            : null;
    const bestMonth = months.reduce<MonthRow | null>(
        (best, row) =>
            row.orderValue > 0 && (!best || row.orderValue > best.orderValue)
                ? row
                : best,
        null,
    );
    const chartData = months.map((row) => ({
        ...row,
        label: `${row.month} ${String(row.year).slice(2)}`,
    }));
    const inProgressMax = Math.max(1, ...IN_PROGRESS.map(count));
    const productsTotal = products.reduce((sum, p) => sum + p.value, 0);
    const topValue = Math.max(1, ...products.map((product) => product.value));
    const ordersLink = (status: OrderStatus) =>
        allOrders({ query: { status, from: range.from, to: range.to } });

    return (
        <div
            className={`space-y-5 transition-opacity ${loading ? 'opacity-60' : ''}`}
            aria-busy={loading}
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="page-title">Reports</h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        {formatMytDate(range.from)} to {formatMytDate(range.to)}
                        . Orders are counted by the day they were placed
                        (Malaysian time).
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => downloadCsv(range, months, totals)}
                    className="btn-secondary"
                >
                    <Download size={14} /> Export CSV
                </button>
            </div>

            <Card className="flex flex-wrap items-center gap-x-4 gap-y-3 p-3">
                <div
                    className="flex rounded-lg bg-muted p-0.5 text-xs font-medium"
                    role="group"
                    aria-label="Quick ranges"
                >
                    {Object.entries(PRESETS).map(([key, preset]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() =>
                                go(
                                    presetFrom(shop.today, preset.months - 1),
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
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <label className="flex items-center gap-1.5">
                        From
                        <input
                            type="date"
                            value={range.from}
                            max={range.to}
                            onChange={(event) =>
                                event.target.value &&
                                go(event.target.value, range.to)
                            }
                            className={FIELD}
                        />
                    </label>
                    <label className="flex items-center gap-1.5">
                        to
                        <input
                            type="date"
                            value={range.to}
                            min={range.from}
                            onChange={(event) =>
                                event.target.value &&
                                go(range.from, event.target.value)
                            }
                            className={FIELD}
                        />
                    </label>
                </div>
            </Card>

            {(errors.from || errors.to) && (
                <p
                    role="alert"
                    className="rounded-md bg-late-bg px-3 py-2 text-sm text-late"
                >
                    {errors.to ?? errors.from} Showing the last valid range.
                </p>
            )}

            {waiting > 0 && (
                <Link
                    href={incoming()}
                    className="flex min-h-11 items-center gap-3 rounded-lg bg-you-bg px-4 py-2.5 text-sm text-you"
                >
                    <Inbox size={18} aria-hidden />
                    <span className="flex-1">
                        <strong>
                            {waiting} new{' '}
                            {waiting === 1 ? 'order is' : 'orders are'}
                        </strong>{' '}
                        waiting for your decision.
                    </span>
                    <span className="font-semibold underline">Review</span>
                </Link>
            )}

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Tile label="Ordered" value={formatRM(totals.orderValue)}>
                    {acceptedOrders === 0 ? (
                        'No accepted orders yet'
                    ) : (
                        <>
                            {acceptedOrders}{' '}
                            {acceptedOrders === 1 ? 'order' : 'orders'}
                            {averageOrder !== null &&
                                ` · about ${formatRM(averageOrder)} each`}
                        </>
                    )}
                </Tile>
                <Tile
                    label="Collected"
                    value={formatRM(totals.collected)}
                    tone="text-done"
                >
                    Verified payments in this range
                </Tile>
                <Tile
                    label="Still owed"
                    value={formatRM(totals.outstanding)}
                    tone="text-you"
                >
                    {paidShare === null ? (
                        'Nothing ordered yet'
                    ) : (
                        <>
                            <span
                                className="mb-1.5 block h-1.5 overflow-hidden rounded-full bg-muted"
                                role="img"
                                aria-label={`${paidShare}% paid`}
                            >
                                <span
                                    className="block h-full rounded-full bg-done"
                                    style={{ width: `${paidShare}%` }}
                                />
                            </span>
                            {paidShare}% of ordered value is paid
                        </>
                    )}
                </Tile>
                <Tile label="Orders placed" value={String(totals.orders)}>
                    {totals.completed} completed
                    {totals.avgLeadDays !== null &&
                        ` · ${totals.avgLeadDays} days average from order to collection`}
                </Tile>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <Section
                    title="Ordered and collected, month by month"
                    hint={
                        bestMonth
                            ? `Best month for orders: ${bestMonth.month} ${bestMonth.year}, ${formatRM(bestMonth.orderValue)}.`
                            : 'No accepted orders in this range yet.'
                    }
                    className="lg:col-span-2"
                >
                    <div
                        role="img"
                        aria-label="Bar chart of order value and collected money for each month. The table below has the same figures."
                    >
                        <ResponsiveContainer width="100%" height={340}>
                            <BarChart
                                data={chartData}
                                margin={{
                                    top: 4,
                                    right: 4,
                                    left: 0,
                                    bottom: 0,
                                }}
                                barGap={4}
                            >
                                <CartesianGrid
                                    strokeDasharray="3 3"
                                    stroke="var(--border)"
                                    vertical={false}
                                />
                                <XAxis
                                    dataKey="label"
                                    interval={
                                        months.length > 12
                                            ? 'preserveStartEnd'
                                            : 0
                                    }
                                    tick={{
                                        fontSize: 11,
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
                                    tickFormatter={(v) => axisRM(Number(v))}
                                    width={72}
                                />
                                <Tooltip
                                    cursor={{
                                        fill: 'var(--muted)',
                                        opacity: 0.5,
                                    }}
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
                                <Legend
                                    verticalAlign="top"
                                    align="right"
                                    height={28}
                                    wrapperStyle={{ fontSize: 12 }}
                                />
                                <Bar
                                    dataKey="orderValue"
                                    fill="var(--primary)"
                                    radius={[4, 4, 0, 0]}
                                    name="Ordered"
                                />
                                <Bar
                                    dataKey="collected"
                                    fill="var(--done)"
                                    radius={[4, 4, 0, 0]}
                                    name="Collected"
                                />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </Section>

                <Section
                    title="Where the orders are now"
                    hint="Orders placed in this range. Tap a row to see them."
                >
                    <ul className="space-y-1">
                        {IN_PROGRESS.map((status) => {
                            const n = count(status);

                            return (
                                <li key={status}>
                                    <Link
                                        href={ordersLink(status)}
                                        className={`block min-h-11 rounded-md px-2 py-1.5 hover:bg-muted ${n === 0 ? 'opacity-50' : ''}`}
                                    >
                                        <span className="mb-1 flex items-center justify-between text-xs">
                                            <span className="text-foreground">
                                                {STATUS_LABEL[status]}
                                            </span>
                                            <span className="font-mono font-semibold text-foreground">
                                                {n}
                                            </span>
                                        </span>
                                        <span className="block h-1.5 overflow-hidden rounded-full bg-muted">
                                            <span
                                                className="block h-full rounded-full bg-primary"
                                                style={{
                                                    width: `${(n / inProgressMax) * 100}%`,
                                                }}
                                            />
                                        </span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                    <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border pt-3">
                        {FINISHED.map((status) => (
                            <Link
                                key={status}
                                href={ordersLink(status)}
                                className="min-h-11 rounded-md bg-muted px-2 py-1.5 text-center hover:bg-muted/70"
                            >
                                <span className="block font-mono text-lg font-semibold text-foreground">
                                    {count(status)}
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                    {STATUS_LABEL[status]}
                                </span>
                            </Link>
                        ))}
                    </div>
                </Section>
            </div>

            <Section
                title="Which products bring in the most?"
                hint="Accepted orders, biggest first. Units are shirts."
            >
                {products.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        No accepted orders in this range.
                    </p>
                ) : (
                    <ol className="space-y-3">
                        {products.map((product, index) => (
                            <li key={product.name}>
                                <div className="mb-1 flex items-baseline justify-between gap-3">
                                    <span className="text-sm font-medium text-foreground">
                                        <span className="mr-2 text-xs text-muted-foreground tabular-nums">
                                            {index + 1}
                                        </span>
                                        {product.name}
                                    </span>
                                    <span className="text-right text-xs text-muted-foreground">
                                        <span className="font-semibold text-foreground">
                                            {formatRM(product.value)}
                                        </span>
                                        {productsTotal > 0 &&
                                            ` (${Math.round((product.value / productsTotal) * 100)}%)`}
                                        <span className="hidden sm:inline">
                                            {' '}
                                            · {product.units} units ·{' '}
                                            {product.orders}{' '}
                                            {product.orders === 1
                                                ? 'order'
                                                : 'orders'}
                                        </span>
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
                                <p className="mt-1 text-xs text-muted-foreground sm:hidden">
                                    {product.units} units · {product.orders}{' '}
                                    {product.orders === 1 ? 'order' : 'orders'}
                                </p>
                            </li>
                        ))}
                    </ol>
                )}
            </Section>

            <Section
                title="Month by month"
                hint="Ordered and still owed count accepted orders placed that month. Collected counts payments verified that month."
            >
                {/* Eight columns do not fit a phone: the table scrolls, and the month stays in view. */}
                <div
                    role="region"
                    aria-label="Month by month"
                    tabIndex={0}
                    className="overflow-x-auto"
                >
                    <table className="w-full text-sm">
                        <thead>
                            <tr>
                                {[
                                    'Month',
                                    'Ordered',
                                    'Collected',
                                    'Still owed',
                                    'Orders',
                                    'Completed',
                                    'Rejected',
                                    'Cancelled',
                                ].map((h, index) => (
                                    <th
                                        key={h}
                                        className={`px-3 py-2 text-xs font-semibold tracking-wide whitespace-nowrap uppercase ${index === 0 ? 'sticky left-0 text-left' : 'text-right'}`}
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
                                    className={`hover:bg-muted/30 ${row.orders === 0 && row.collected === 0 ? 'text-muted-foreground' : ''}`}
                                >
                                    <td className="sticky left-0 bg-card px-3 py-3 font-semibold whitespace-nowrap">
                                        {row.month} {row.year}
                                    </td>
                                    <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">
                                        {figure(row.orderValue, true)}
                                    </td>
                                    <td className="px-3 py-3 text-right whitespace-nowrap text-done tabular-nums">
                                        {figure(row.collected, true)}
                                    </td>
                                    <td className="px-3 py-3 text-right whitespace-nowrap text-you tabular-nums">
                                        {figure(row.outstanding, true)}
                                    </td>
                                    <td className="px-3 py-3 text-right tabular-nums">
                                        {figure(row.orders)}
                                    </td>
                                    <td className="px-3 py-3 text-right tabular-nums">
                                        {figure(row.completed)}
                                    </td>
                                    <td className="px-3 py-3 text-right tabular-nums">
                                        {figure(row.rejected)}
                                    </td>
                                    <td className="px-3 py-3 text-right tabular-nums">
                                        {figure(row.cancelled)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot>
                            <tr className="border-t-2 border-border font-semibold">
                                <td className="sticky left-0 bg-card px-3 py-3">
                                    Total
                                </td>
                                {[
                                    figure(totals.orderValue, true),
                                    figure(totals.collected, true),
                                    figure(totals.outstanding, true),
                                    figure(totals.orders),
                                    figure(totals.completed),
                                    figure(totals.rejected),
                                    figure(totals.cancelled),
                                ].map((cell, index) => (
                                    <td
                                        key={index}
                                        className="px-3 py-3 text-right whitespace-nowrap tabular-nums"
                                    >
                                        {cell}
                                    </td>
                                ))}
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </Section>
        </div>
    );
}
