import { router } from '@inertiajs/react';
import { useRef, useState } from 'react';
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
    errors?: Record<string, string>;
};

export default function Checkout({
    order,
    kind,
    amount,
    methods,
    instructions,
    pending,
    errors = {},
}: Props) {
    const root = useRef<HTMLDivElement>(null);
    const [method, setMethod] = useState(methods[0] ?? 'bank_transfer');
    const [reference, setReference] = useState('');
    const [receipt, setReceipt] = useState<File | null>(null);
    const [submitting, setSubmitting] = useState(false);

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

    return (
        <div ref={root} className="mx-auto max-w-3xl space-y-5">
            <div data-pay-section>
                <h1 className="text-xl font-bold text-foreground">
                    {kind === 'balance' ? 'Pay balance' : 'Pay deposit'}
                </h1>
                <p className="mt-0.5 text-sm text-muted-foreground">
                    {orderNumber(order)} · {orderTitle(order)}
                </p>
            </div>

            <div className="grid gap-5 lg:grid-cols-5">
                <div data-pay-section className="space-y-4 lg:col-span-3">
                    {pending ? (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
                            <p className="font-semibold">
                                Waiting for the tailor to verify your payment
                            </p>
                            <p className="mt-1">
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
                        <div className="rounded-lg border border-border bg-card p-5 text-sm text-amber-700">
                            This order is not ready for a payment.
                        </div>
                    ) : (
                        <>
                            <div className="rounded-lg border border-border bg-card p-5">
                                <p className="text-sm font-semibold text-foreground">
                                    1. Pay the tailor
                                </p>
                                <div className="mt-3 space-y-1.5 text-sm">
                                    <p className="text-muted-foreground">
                                        Bank transfer to
                                    </p>
                                    <p className="font-medium text-foreground">
                                        {instructions.bank_name}
                                    </p>
                                    <p className="text-foreground">
                                        {instructions.account_name}
                                    </p>
                                    <p className="font-mono text-foreground">
                                        {instructions.account_number}
                                    </p>
                                    <p className="pt-2 text-muted-foreground">
                                        or DuitNow to{' '}
                                        <span className="font-medium text-foreground">
                                            {instructions.duitnow_id}
                                        </span>
                                    </p>
                                    <p className="pt-2 text-muted-foreground">
                                        or pay cash at the shop.
                                    </p>
                                </div>
                                <p className="mt-3 text-xs text-muted-foreground">
                                    Use {orderNumber(order)} as the payment
                                    reference so the tailor can match it.
                                </p>
                            </div>

                            <div className="rounded-lg border border-border bg-card p-5">
                                <p className="text-sm font-semibold text-foreground">
                                    2. Tell us what you paid
                                </p>
                                <div className="mt-3 grid grid-cols-3 gap-2">
                                    {methods.map((option) => (
                                        <button
                                            key={option}
                                            type="button"
                                            onClick={() => setMethod(option)}
                                            className={`rounded-lg border px-3 py-2.5 text-sm font-medium ${method === option ? 'border-foreground bg-muted text-foreground' : 'border-border text-muted-foreground'}`}
                                        >
                                            {METHOD_LABELS[option] ?? option}
                                        </button>
                                    ))}
                                </div>

                                {method !== 'cash' && (
                                    <div className="mt-4 space-y-3">
                                        <label className="block text-xs font-medium text-foreground">
                                            Transaction reference
                                            <input
                                                value={reference}
                                                onChange={(event) =>
                                                    setReference(
                                                        event.target.value,
                                                    )
                                                }
                                                maxLength={100}
                                                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none"
                                            />
                                            {errors.reference && (
                                                <span className="mt-1 block text-xs text-red-700">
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
                                                            .files?.[0] ?? null,
                                                    )
                                                }
                                                className="mt-1 block w-full text-sm"
                                            />
                                            {errors.receipt && (
                                                <span className="mt-1 block text-xs text-red-700">
                                                    {errors.receipt}
                                                </span>
                                            )}
                                        </label>
                                    </div>
                                )}
                                {method === 'cash' && (
                                    <p className="mt-4 text-xs text-muted-foreground">
                                        The tailor confirms the cash when you
                                        hand it over.
                                    </p>
                                )}
                                {errors.method && (
                                    <p className="mt-3 text-sm text-red-700">
                                        {errors.method}
                                    </p>
                                )}
                            </div>
                        </>
                    )}
                </div>

                <div
                    data-pay-section
                    className="rounded-lg border border-border bg-card p-5 lg:col-span-2"
                >
                    <p className="text-sm font-semibold text-foreground">
                        Amount due
                    </p>
                    <p className="mt-2 text-2xl font-semibold text-foreground">
                        {formatRM(amount)}
                    </p>
                    <div className="mt-4 space-y-2 text-sm">
                        <div className="flex justify-between gap-3">
                            <span className="text-muted-foreground">
                                Order total
                            </span>
                            <span>{formatRM(order.total)}</span>
                        </div>
                        <div className="flex justify-between gap-3">
                            <span className="text-muted-foreground">
                                Deposit
                            </span>
                            <span>{formatRM(order.deposit)}</span>
                        </div>
                        <div className="flex justify-between gap-3">
                            <span className="text-muted-foreground">
                                Balance
                            </span>
                            <span>{formatRM(order.remaining)}</span>
                        </div>
                    </div>
                    {kind && !pending && (
                        <button
                            type="button"
                            onClick={submit}
                            disabled={submitting}
                            className="mt-5 w-full rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                        >
                            {submitting
                                ? 'Sending…'
                                : `I paid ${formatRM(amount)}`}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() =>
                            router.visit(`/order-tracking/${order.id}`)
                        }
                        className="mt-2 w-full rounded-lg border border-border py-2.5 text-sm"
                    >
                        Back to order
                    </button>
                </div>
            </div>
        </div>
    );
}
