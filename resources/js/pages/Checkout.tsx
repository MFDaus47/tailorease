import { router } from '@inertiajs/react';
import {
    Banknote,
    Check,
    ChevronDown,
    Copy,
    Landmark,
    Lock,
    QrCode,
    ShieldCheck,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { METHOD_LABELS } from '@/components/orders/PaymentsCard';
import type { Payment } from '@/components/orders/PaymentsCard';
import { gsap, motionReduced, useGSAP } from '@/lib/gsap';
import { formatRM } from '@/lib/money';
import { orderNumber, orderTitle } from '@/lib/order-label';

type Order = {
    id: string;
    number?: string | null;
    name?: string | null;
    product: string;
    status: string;
    deposit: number;
    remaining: number;
    owed: number;
    total: number;
};

type Instructions = {
    bank_name: string;
    account_name: string;
    account_number: string;
    duitnow_id: string;
};

type Props = {
    order: Order;
    kind: 'deposit' | 'balance' | null;
    amount: number;
    methods: string[];
    instructions: Instructions;
    pending: Payment | null;
    chipEnabled: boolean;
    chipUrl: string | null;
    errors?: Record<string, string>;
};

const METHOD_ICON: Record<string, React.ReactNode> = {
    bank_transfer: <Landmark size={16} aria-hidden />,
    duitnow: <QrCode size={16} aria-hidden />,
    cash: <Banknote size={16} aria-hidden />,
};

function CopyRow({ label, value }: { label: string; value: string }) {
    const [done, setDone] = useState(false);

    return (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2">
            <div className="min-w-0">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="truncate font-mono text-sm text-foreground">
                    {value}
                </p>
            </div>
            <button
                type="button"
                onClick={() => {
                    navigator.clipboard?.writeText(value);
                    setDone(true);
                    toast.success(`${label} copied`);
                    setTimeout(() => setDone(false), 1500);
                }}
                aria-label={`Copy ${label}`}
                className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md border border-input px-3 text-xs font-medium hover:bg-muted"
            >
                {done ? <Check size={14} /> : <Copy size={14} />}
                <span className="hidden sm:inline">
                    {done ? 'Copied' : 'Copy'}
                </span>
            </button>
        </div>
    );
}

export default function Checkout({
    order,
    kind,
    amount,
    methods,
    instructions,
    pending,
    chipEnabled,
    chipUrl,
    errors = {},
}: Props) {
    const root = useRef<HTMLDivElement>(null);
    const [method, setMethod] = useState(methods[0] ?? 'bank_transfer');
    const [reference, setReference] = useState('');
    const [receipt, setReceipt] = useState<File | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [showOther, setShowOther] = useState(!chipEnabled);

    useGSAP(
        () => {
            if (motionReduced()) {
                return;
            }

            gsap.from('[data-pay-section]', {
                y: 8,
                opacity: 0,
                duration: 0.3,
                stagger: 0.05,
                ease: 'power2.out',
                clearProps: 'transform,opacity',
            });
        },
        { scope: root },
    );

    const submit = () => {
        if (!kind || submitting) {
            return;
        }

        setSubmitting(true);
        router.post(
            `/orders/${order.id}/payments`,
            {
                kind,
                method,
                reference: method === 'cash' ? '' : reference,
                receipt,
            },
            {
                forceFormData: true,
                onFinish: () => setSubmitting(false),
            },
        );
    };

    const payOnline = () => {
        if (submitting) {
            return;
        }

        setSubmitting(true);
        router.post(
            `/orders/${order.id}/payments/chip`,
            {},
            { onFinish: () => setSubmitting(false) },
        );
    };

    const heading = kind === 'balance' ? 'Pay the balance' : 'Pay the deposit';
    const manualLabel =
        method === 'cash'
            ? "Tell the shop I'll pay cash"
            : `I paid ${formatRM(amount)}`;

    return (
        <div ref={root} className="mx-auto max-w-4xl space-y-6">
            <div data-pay-section>
                <p className="font-mono text-xs text-muted-foreground">
                    {orderNumber(order)} · {orderTitle(order)}
                </p>
                <h1 className="page-title">{heading}</h1>
            </div>

            <div className="grid gap-5 lg:grid-cols-5">
                <div data-pay-section className="space-y-4 lg:col-span-3">
                    {pending?.method === 'chip' ? (
                        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 text-sm">
                            <p className="font-display text-lg font-semibold">
                                Your online payment is not finished
                            </p>
                            <p className="mt-1 text-muted-foreground">
                                {formatRM(pending.amount)} is waiting on CHIP.
                                If you already paid, check again and the order
                                moves on by itself. An unfinished payment
                                expires after 30 minutes.
                            </p>
                            <div className="mt-4 flex flex-wrap gap-2">
                                {chipUrl && (
                                    <a
                                        href={chipUrl}
                                        className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground"
                                    >
                                        Continue to CHIP
                                    </a>
                                )}
                                <button
                                    type="button"
                                    onClick={() =>
                                        router.get(
                                            `/orders/${order.id}/payments/chip-return`,
                                        )
                                    }
                                    className="min-h-11 rounded-md border border-input bg-card px-4 text-sm font-semibold"
                                >
                                    I paid, check now
                                </button>
                                <button
                                    type="button"
                                    onClick={() =>
                                        router.post(
                                            `/orders/${order.id}/payments/chip-cancel`,
                                        )
                                    }
                                    className="min-h-11 rounded-md px-4 text-sm text-muted-foreground underline"
                                >
                                    Cancel and pay another way
                                </button>
                            </div>
                        </div>
                    ) : pending ? (
                        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 text-sm">
                            <p className="font-display text-lg font-semibold">
                                Waiting for the shop to confirm
                            </p>
                            <p className="mt-1 text-muted-foreground">
                                You sent {formatRM(pending.amount)} by{' '}
                                {METHOD_LABELS[pending.method] ??
                                    pending.method}
                                {pending.reference
                                    ? ` (ref ${pending.reference})`
                                    : ''}
                                . The order moves on once the tailor confirms
                                the money arrived.
                            </p>
                        </div>
                    ) : !kind ? (
                        <div className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
                            This order is not ready for a payment yet.
                        </div>
                    ) : (
                        <>
                            {chipEnabled && (
                                <section className="relative overflow-hidden rounded-xl border-2 border-primary bg-card p-6">
                                    <span className="absolute top-0 right-0 rounded-bl-lg bg-primary px-3 py-1 text-[11px] font-semibold tracking-wide text-primary-foreground uppercase">
                                        Fastest
                                    </span>
                                    <h2 className="font-display text-xl font-semibold">
                                        Pay online
                                    </h2>
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        Online banking (FPX), card, DuitNow QR
                                        or e-wallet. Your order moves on the
                                        moment it goes through, with nothing to
                                        upload and no waiting for the shop.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={payOnline}
                                        disabled={submitting}
                                        className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-base font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
                                    >
                                        <Lock size={16} aria-hidden />
                                        {submitting
                                            ? 'Opening CHIP…'
                                            : `Pay ${formatRM(amount)} online`}
                                    </button>
                                    <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                                        <ShieldCheck size={13} aria-hidden />
                                        Secured by CHIP.
                                    </p>
                                </section>
                            )}

                            {chipEnabled && (
                                <button
                                    type="button"
                                    onClick={() => setShowOther((v) => !v)}
                                    aria-expanded={showOther}
                                    className="flex min-h-11 w-full items-center justify-between rounded-lg border border-border bg-card px-4 text-sm font-medium"
                                >
                                    Other ways to pay: bank, DuitNow or cash
                                    <ChevronDown
                                        size={16}
                                        aria-hidden
                                        className={`transition-transform ${showOther ? 'rotate-180' : ''}`}
                                    />
                                </button>
                            )}

                            {showOther && (
                                <section className="space-y-4 rounded-xl border border-border bg-card p-5">
                                    <div
                                        role="tablist"
                                        className="grid grid-cols-3 gap-2"
                                    >
                                        {methods.map((option) => (
                                            <button
                                                key={option}
                                                type="button"
                                                role="tab"
                                                aria-selected={
                                                    method === option
                                                }
                                                onClick={() =>
                                                    setMethod(option)
                                                }
                                                className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg border px-2 text-xs font-medium transition ${method === option ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground hover:bg-muted'}`}
                                            >
                                                {METHOD_ICON[option]}
                                                {METHOD_LABELS[option] ??
                                                    option}
                                            </button>
                                        ))}
                                    </div>

                                    {method === 'bank_transfer' && (
                                        <div className="space-y-2">
                                            <p className="text-sm text-muted-foreground">
                                                Transfer {formatRM(amount)} to:
                                            </p>
                                            <CopyRow
                                                label="Bank"
                                                value={instructions.bank_name}
                                            />
                                            <CopyRow
                                                label="Account name"
                                                value={
                                                    instructions.account_name
                                                }
                                            />
                                            <CopyRow
                                                label="Account number"
                                                value={
                                                    instructions.account_number
                                                }
                                            />
                                        </div>
                                    )}
                                    {method === 'duitnow' && (
                                        <div className="space-y-2">
                                            <p className="text-sm text-muted-foreground">
                                                Send {formatRM(amount)} with
                                                DuitNow to:
                                            </p>
                                            <CopyRow
                                                label="DuitNow ID"
                                                value={instructions.duitnow_id}
                                            />
                                            {/* TODO(reezal): add the shop's DuitNow QR image here. */}
                                        </div>
                                    )}
                                    {method === 'cash' && (
                                        <p className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
                                            Bring {formatRM(amount)} to the
                                            shop. Tap the button below so the
                                            tailor knows to expect you; the
                                            order moves on once they confirm the
                                            cash.
                                        </p>
                                    )}

                                    {method !== 'cash' && (
                                        <div className="space-y-3 border-t border-border pt-4">
                                            <p className="text-xs text-muted-foreground">
                                                Put{' '}
                                                <span className="font-mono text-foreground">
                                                    {orderNumber(order)}
                                                </span>{' '}
                                                in the payment note so the
                                                tailor can match it, then tell
                                                us what you paid.
                                            </p>
                                            <label className="block text-xs font-medium text-foreground">
                                                Transaction reference (required)
                                                <input
                                                    required
                                                    value={reference}
                                                    onChange={(event) =>
                                                        setReference(
                                                            event.target.value,
                                                        )
                                                    }
                                                    maxLength={100}
                                                    className="mt-1 min-h-11 w-full rounded-md border border-input bg-[var(--field)] px-3 text-sm"
                                                />
                                                {errors.reference && (
                                                    <span className="mt-1 block text-xs text-destructive">
                                                        {errors.reference}
                                                    </span>
                                                )}
                                            </label>
                                            <label className="block text-xs font-medium text-foreground">
                                                Receipt (photo or PDF, optional)
                                                <input
                                                    type="file"
                                                    accept="image/png,image/jpeg,application/pdf"
                                                    onChange={(event) =>
                                                        setReceipt(
                                                            event.target
                                                                .files?.[0] ??
                                                                null,
                                                        )
                                                    }
                                                    className="mt-1 block w-full text-sm"
                                                />
                                                {errors.receipt && (
                                                    <span className="mt-1 block text-xs text-destructive">
                                                        {errors.receipt}
                                                    </span>
                                                )}
                                            </label>
                                        </div>
                                    )}
                                    {errors.method && (
                                        <p className="text-sm text-destructive">
                                            {errors.method}
                                        </p>
                                    )}
                                    <button
                                        type="button"
                                        onClick={submit}
                                        disabled={submitting}
                                        className="min-h-11 w-full rounded-lg border border-primary bg-card px-4 text-sm font-semibold text-primary hover:bg-primary/10 disabled:opacity-50"
                                    >
                                        {submitting ? 'Sending…' : manualLabel}
                                    </button>
                                </section>
                            )}
                        </>
                    )}
                </div>

                <aside
                    data-pay-section
                    className="h-fit rounded-xl border border-border bg-card p-5 lg:sticky lg:top-6 lg:col-span-2"
                >
                    <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                        Amount due now
                    </p>
                    <p className="mt-1 font-display text-4xl font-bold">
                        {formatRM(amount)}
                    </p>
                    <dl className="mt-5 space-y-2 border-t border-border pt-4 text-sm">
                        <div className="flex justify-between gap-3">
                            <dt className="text-muted-foreground">
                                Order total
                            </dt>
                            <dd>{formatRM(order.total)}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                            <dt className="text-muted-foreground">Deposit</dt>
                            <dd>{formatRM(order.deposit)}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                            <dt className="text-muted-foreground">
                                Still to pay
                            </dt>
                            <dd>{formatRM(order.owed)}</dd>
                        </div>
                    </dl>
                    <button
                        type="button"
                        onClick={() =>
                            router.visit(`/order-tracking/${order.id}`)
                        }
                        className="mt-5 min-h-11 w-full rounded-lg border border-border text-sm hover:bg-muted"
                    >
                        Back to order
                    </button>
                </aside>
            </div>
        </div>
    );
}
