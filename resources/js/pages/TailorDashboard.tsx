import { Link, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { DueBadge, StatusPill } from '@/components/orders/order-ui';
import PaymentsCard from '@/components/orders/PaymentsCard';
import type { Payment } from '@/components/orders/PaymentsCard';
import RejectOrderDialog from '@/components/orders/RejectOrderDialog';
import { formatRM } from '@/lib/money';
import { orderNumber, orderTitle } from '@/lib/order-label';
import { STATUS_LABEL } from '@/lib/order-status';
import type { OrderStatus } from '@/lib/order-status';

type Row = {
    id: string;
    number?: string | null;
    name?: string | null;
    product?: string | null;
    customer: string;
    quantity: number;
    status: OrderStatus;
    due_date: string | null;
    total: number;
    owed: number;
    fulfilment: 'pickup' | 'delivery';
};

type Props = {
    decide: Row[];
    payments: Payment[];
    paymentsTotal: number;
    overdue: Row[];
    dueSoon: Row[];
    owed: Row[];
    changes: Row[];
    parcels: Row[];
    refunds: (Row & { refundDue: number })[];
    stats: { statusCounts: Record<string, number> };
};

const STAGES: OrderStatus[] = [
    'accepted',
    'deposit_paid',
    'in_production',
    'quality_check',
    'ready',
];

function Section({
    title,
    count,
    children,
}: {
    title: string;
    count?: number;
    children: React.ReactNode;
}) {
    return (
        <section className="space-y-2">
            <h2 className="font-display text-lg font-bold tracking-wide uppercase">
                {title}
                {count !== undefined && (
                    <span className="ml-2 font-mono text-sm font-medium text-muted-foreground">
                        {count}
                    </span>
                )}
            </h2>
            {children}
        </section>
    );
}

/** One ticket line: the job, who it is for, when it is due, what is owed. */
function Ticket({ order, action }: { order: Row; action?: React.ReactNode }) {
    return (
        <li className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-border bg-card p-3">
            <Link
                href={`/order-tracking/${order.id}`}
                className="min-w-0 flex-1 basis-56"
            >
                <span className="block font-mono text-xs text-muted-foreground">
                    {orderNumber(order)}
                </span>
                <span className="block truncate font-semibold">
                    {orderTitle(order)}
                </span>
                <span className="block truncate text-sm text-muted-foreground">
                    {order.customer} · {order.quantity} pcs
                </span>
            </Link>
            <div className="flex w-40 flex-col items-start gap-1 text-sm">
                <StatusPill order={order} role="tailor" />
                <DueBadge due={order.due_date} status={order.status} />
            </div>
            {order.owed > 0 && (
                <p className="text-sm">
                    <span className="text-muted-foreground">Owes </span>
                    <span className="font-mono font-medium">
                        {formatRM(order.owed)}
                    </span>
                </p>
            )}
            {action}
        </li>
    );
}

function DecideTicket({
    order,
    onReject,
}: {
    order: Row;
    onReject: (id: string) => void;
}) {
    const [fee, setFee] = useState('');
    const [feeError, setFeeError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const delivery = order.fulfilment === 'delivery';

    const accept = () => {
        setBusy(true);
        router.post(
            `/incoming/${encodeURIComponent(order.id)}/accept`,
            delivery && fee.trim() ? { delivery_fee: fee.trim() } : {},
            {
                preserveScroll: true,
                onError: (errors) => setFeeError(errors.delivery_fee ?? null),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <Ticket
            order={order}
            action={
                <div className="flex flex-wrap items-end gap-2">
                    {delivery && (
                        <label className="text-xs text-muted-foreground">
                            Delivery fee (RM)
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                inputMode="decimal"
                                value={fee}
                                onChange={(event) => setFee(event.target.value)}
                                className="mt-1 block min-h-11 w-28 rounded-md border border-input bg-[var(--field)] px-3 text-sm text-foreground"
                            />
                        </label>
                    )}
                    <button
                        type="button"
                        disabled={busy}
                        onClick={accept}
                        className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                    >
                        {busy ? 'Accepting…' : 'Accept'}
                    </button>
                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => onReject(order.id)}
                        className="btn-secondary"
                    >
                        Reject
                    </button>
                    {feeError && (
                        <p
                            role="alert"
                            className="basis-full text-xs text-destructive"
                        >
                            {feeError}
                        </p>
                    )}
                </div>
            }
        />
    );
}

/** A customer at the counter shows six digits; this opens their order. */
function CollectForm() {
    const form = useForm({ code: '' });

    return (
        <form
            className="rounded-md border border-border bg-card p-3"
            onSubmit={(event) => {
                event.preventDefault();
                form.post('/collect');
            }}
        >
            <label
                htmlFor="pickup-code"
                className="text-sm font-semibold text-foreground"
            >
                Pickup code
            </label>
            <div className="mt-1 flex gap-2">
                <input
                    id="pickup-code"
                    value={form.data.code}
                    onChange={(event) =>
                        form.setData(
                            'code',
                            event.target.value.replace(/\D/g, '').slice(0, 6),
                        )
                    }
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="6 digits"
                    className="min-h-11 w-40 rounded-md border border-input bg-[var(--field)] px-3 font-mono text-lg tracking-widest text-foreground"
                />
                <button
                    type="submit"
                    disabled={form.data.code.length !== 6 || form.processing}
                    className="btn-secondary"
                >
                    Open order
                </button>
            </div>
            {form.errors.code && (
                <p role="alert" className="mt-1 text-sm text-destructive">
                    {form.errors.code}
                </p>
            )}
        </form>
    );
}

export default function TailorDashboard({
    decide,
    payments,
    paymentsTotal,
    overdue,
    dueSoon,
    owed,
    changes,
    parcels,
    refunds,
    stats,
}: Props) {
    const [rejectTarget, setRejectTarget] = useState<string | null>(null);
    const [rejecting, setRejecting] = useState(false);

    const reject = (reason: string, notes: string) => {
        if (!rejectTarget) {
            return;
        }

        setRejecting(true);
        router.post(
            `/incoming/${encodeURIComponent(rejectTarget)}/reject`,
            { reason, notes },
            {
                preserveScroll: true,
                onSuccess: () => setRejectTarget(null),
                onFinish: () => setRejecting(false),
            },
        );
    };

    const inProduction = STAGES.reduce(
        (sum, stage) => sum + (stats.statusCounts[stage] ?? 0),
        0,
    );
    const nothingToDo =
        !decide.length &&
        !payments.length &&
        !overdue.length &&
        !dueSoon.length &&
        !owed.length &&
        !changes.length &&
        !parcels.length &&
        !refunds.length;

    return (
        <div className="mx-auto max-w-4xl space-y-8">
            <header>
                <h1 className="page-title">Today</h1>
                <p className="mt-0.5 text-sm text-muted-foreground">
                    {nothingToDo
                        ? 'Nothing needs you right now.'
                        : 'What needs you, most urgent first.'}
                </p>
            </header>

            <CollectForm />

            {decide.length > 0 && (
                <Section title="Needs your decision" count={decide.length}>
                    <ul className="space-y-2">
                        {decide.map((order) => (
                            <DecideTicket
                                key={order.id}
                                order={order}
                                onReject={setRejectTarget}
                            />
                        ))}
                    </ul>
                </Section>
            )}

            {changes.length > 0 && (
                <Section title="Change requests" count={changes.length}>
                    <ul className="space-y-2">
                        {changes.map((order) => (
                            <Ticket key={order.id} order={order} />
                        ))}
                    </ul>
                </Section>
            )}

            {payments.length > 0 && (
                <Section title="Payments to verify" count={paymentsTotal}>
                    <PaymentsCard
                        payments={payments}
                        canVerify
                        title={`${paymentsTotal} waiting`}
                    />
                    {paymentsTotal > payments.length && (
                        <Link
                            href="/payments"
                            className="inline-flex min-h-11 items-center text-sm font-medium underline"
                        >
                            See all {paymentsTotal}
                        </Link>
                    )}
                </Section>
            )}

            {overdue.length > 0 && (
                <Section title="Overdue" count={overdue.length}>
                    <ul className="space-y-2">
                        {overdue.map((order) => (
                            <Ticket key={order.id} order={order} />
                        ))}
                    </ul>
                </Section>
            )}

            {dueSoon.length > 0 && (
                <Section title="Due this week" count={dueSoon.length}>
                    <ul className="space-y-2">
                        {dueSoon.map((order) => (
                            <Ticket key={order.id} order={order} />
                        ))}
                    </ul>
                </Section>
            )}

            {parcels.length > 0 && (
                <Section title="Parcels to send" count={parcels.length}>
                    <ul className="space-y-2">
                        {parcels.map((order) => (
                            <Ticket key={order.id} order={order} />
                        ))}
                    </ul>
                </Section>
            )}

            {owed.length > 0 && (
                <Section title="Ready, balance owed" count={owed.length}>
                    <ul className="space-y-2">
                        {owed.map((order) => (
                            <Ticket key={order.id} order={order} />
                        ))}
                    </ul>
                </Section>
            )}

            {refunds.length > 0 && (
                <Section title="Refunds to send" count={refunds.length}>
                    <ul className="space-y-2">
                        {refunds.map((order) => (
                            <Ticket
                                key={order.id}
                                order={{ ...order, owed: 0 }}
                                action={
                                    <div className="flex flex-wrap items-center gap-3">
                                        <span className="font-mono text-sm font-medium">
                                            {formatRM(order.refundDue)}
                                        </span>
                                        <button
                                            type="button"
                                            className="btn-secondary"
                                            onClick={() => {
                                                if (
                                                    window.confirm(
                                                        `Mark ${formatRM(order.refundDue)} as sent to ${order.customer}? They will be told.`,
                                                    )
                                                ) {
                                                    router.post(
                                                        `/orders/${order.id}/refund-paid`,
                                                        {},
                                                        {
                                                            preserveScroll: true,
                                                        },
                                                    );
                                                }
                                            }}
                                        >
                                            Mark as sent
                                        </button>
                                    </div>
                                }
                            />
                        ))}
                    </ul>
                </Section>
            )}

            <Section title="In production" count={inProduction}>
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {STAGES.map((stage) => (
                        <li key={stage}>
                            <Link
                                href="/kanban"
                                className="flex min-h-11 flex-col rounded-md border border-border bg-card p-3"
                            >
                                <span className="font-mono text-2xl font-medium">
                                    {stats.statusCounts[stage] ?? 0}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {STATUS_LABEL[stage]}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </Section>

            <RejectOrderDialog
                key={rejectTarget ?? 'reject'}
                open={rejectTarget !== null}
                busy={rejecting}
                onClose={() => setRejectTarget(null)}
                onConfirm={reject}
            />
        </div>
    );
}
