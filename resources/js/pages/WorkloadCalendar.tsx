import { Link, usePage } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { STATUS_LABEL } from '@/lib/order-status';
import type { OrderStatus } from '@/lib/order-status';

type Item = {
    id: string;
    number: string;
    name: string;
    customer: string;
    status: string;
    dueDate: string;
};

type Props = {
    month: string;
    label: string;
    previous: string;
    next: string;
    startOffset: number;
    daysInMonth: number;
    orders: Item[];
    shop: { today: string };
};

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function OrderLink({ order }: { order: Item }) {
    return (
        <Link
            href={`/order-tracking/${order.id}`}
            className="block rounded-md border border-border bg-card px-2 py-1.5 text-xs hover:bg-muted"
        >
            <span className="block font-bold break-words text-foreground">
                {order.name}
            </span>
            <span className="block break-words text-muted-foreground">
                {order.number} · {order.customer}
            </span>
            <span className="block text-muted-foreground">
                {STATUS_LABEL[order.status as OrderStatus] ?? order.status}
            </span>
        </Link>
    );
}

export default function WorkloadCalendar() {
    const {
        month,
        label,
        previous,
        next,
        startOffset,
        daysInMonth,
        orders,
        shop,
    } = usePage<Props>().props;

    const byDay = new Map<string, Item[]>();
    orders.forEach((order) =>
        byDay.set(order.dueDate, [...(byDay.get(order.dueDate) ?? []), order]),
    );
    const dayKey = (day: number) => `${month}-${String(day).padStart(2, '0')}`;
    const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
    const busy = days.filter((day) => byDay.has(dayKey(day)));

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="page-title">Workload</h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        Orders still in the shop, on the day they are due.{' '}
                        {orders.length} due in {label}.
                    </p>
                </div>
                <div className="flex items-center gap-1">
                    <Link
                        href={`/calendar?month=${previous}`}
                        aria-label="Previous month"
                        className="grid size-11 place-items-center rounded-lg border border-border hover:bg-muted"
                    >
                        <ChevronLeft size={18} />
                    </Link>
                    <span className="min-w-32 text-center text-sm font-bold">
                        {label}
                    </span>
                    <Link
                        href={`/calendar?month=${next}`}
                        aria-label="Next month"
                        className="grid size-11 place-items-center rounded-lg border border-border hover:bg-muted"
                    >
                        <ChevronRight size={18} />
                    </Link>
                </div>
            </div>

            {/* Phones: only the days that have something due. */}
            <div className="space-y-3 md:hidden">
                {busy.length === 0 && (
                    <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
                        Nothing is due this month.
                    </p>
                )}
                {busy.map((day) => (
                    <section key={day}>
                        <h2 className="mb-1 text-xs font-bold text-muted-foreground">
                            {day} {label.split(' ')[0]}
                            {dayKey(day) === shop.today && ' · today'}
                        </h2>
                        <div className="space-y-1.5">
                            {byDay.get(dayKey(day))?.map((order) => (
                                <OrderLink key={order.id} order={order} />
                            ))}
                        </div>
                    </section>
                ))}
            </div>

            {/* Wider screens: the month as a Monday-first grid. */}
            <div className="hidden grid-cols-7 gap-1.5 md:grid">
                {WEEKDAYS.map((name) => (
                    <div
                        key={name}
                        className="px-1 text-xs font-bold text-muted-foreground"
                    >
                        {name}
                    </div>
                ))}
                {Array.from({ length: startOffset }, (_, i) => (
                    <div key={`blank-${i}`} />
                ))}
                {days.map((day) => (
                    <div
                        key={day}
                        className={`min-h-24 min-w-0 space-y-1 rounded-lg border p-1.5 ${
                            dayKey(day) === shop.today
                                ? 'border-primary bg-muted/50'
                                : 'border-border bg-muted/20'
                        }`}
                    >
                        <div className="text-xs font-bold text-muted-foreground">
                            {day}
                        </div>
                        {byDay.get(dayKey(day))?.map((order) => (
                            <OrderLink key={order.id} order={order} />
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
}
