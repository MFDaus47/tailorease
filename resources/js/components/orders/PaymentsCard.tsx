import { router } from '@inertiajs/react';
import { Check, FileText, X } from 'lucide-react';
import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { formatMyt } from '@/lib/datetime';
import { formatRM } from '@/lib/money';

export type Payment = {
    id: string;
    kind: 'deposit' | 'balance';
    method: string;
    status: 'pending' | 'verified' | 'rejected';
    amount: number;
    reference: string | null;
    hasReceipt: boolean;
    note: string | null;
    submittedAt: string | null;
    verifiedAt: string | null;
    // Only on the tailor's list of payments to verify.
    orderId?: string;
    orderNumber?: string;
    customer?: string;
};

export const METHOD_LABELS: Record<string, string> = {
    bank_transfer: 'Bank transfer',
    duitnow: 'DuitNow',
    cash: 'Cash',
    chip: 'Online (CHIP)',
    legacy: 'Recorded before verification',
};

const STATUS_LABELS: Record<
    Payment['status'],
    { label: string; className: string }
> = {
    pending: {
        label: 'Waiting for the tailor',
        className:
            'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300',
    },
    verified: {
        label: 'Verified',
        className:
            'border-emerald-600/40 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300',
    },
    rejected: {
        label: 'Not accepted',
        className: 'border-destructive/40 bg-destructive/10 text-destructive',
    },
};

export default function PaymentsCard({
    payments,
    canVerify,
    title = 'Payments',
}: {
    payments: Payment[];
    canVerify: boolean;
    title?: string;
}) {
    const [busy, setBusy] = useState<string | null>(null);
    const [rejecting, setRejecting] = useState<string | null>(null);
    const [reason, setReason] = useState('');
    const [error, setError] = useState('');

    if (payments.length === 0) {
        return null;
    }

    const verify = (payment: Payment) => {
        setBusy(payment.id);
        router.post(
            `/payments/${payment.id}/verify`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusy(null),
            },
        );
    };

    const cancelReject = () => {
        setRejecting(null);
        setError('');
    };

    const reject = (payment: Payment) => {
        if (!reason.trim()) {
            setError('Say why the payment is not accepted.');

            return;
        }

        setBusy(payment.id);
        router.post(
            `/payments/${payment.id}/reject`,
            { reason },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setRejecting(null);
                    setReason('');
                    setError('');
                },
                onFinish: () => setBusy(null),
            },
        );
    };

    return (
        <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-foreground">
                {title}
            </h3>
            <ul className="space-y-3">
                {payments.map((payment) => {
                    const status =
                        payment.method === 'chip' &&
                        payment.status === 'pending'
                            ? {
                                  ...STATUS_LABELS.pending,
                                  label: 'Waiting for online payment',
                              }
                            : STATUS_LABELS[payment.status];

                    return (
                        <li
                            key={payment.id}
                            className="rounded-lg border border-border p-3 text-sm"
                        >
                            {payment.orderId && (
                                <button
                                    onClick={() =>
                                        router.visit(
                                            `/order-tracking/${payment.orderId}`,
                                        )
                                    }
                                    className="mb-1 text-xs font-semibold text-primary"
                                >
                                    {payment.orderNumber} · {payment.customer}
                                </button>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-medium text-foreground capitalize">
                                    {payment.kind} · {formatRM(payment.amount)}
                                </span>
                                <span
                                    className={`rounded-full border px-2 py-0.5 text-xs font-medium ${status.className}`}
                                >
                                    {status.label}
                                </span>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {METHOD_LABELS[payment.method] ??
                                    payment.method}
                                {payment.reference
                                    ? ` · Ref ${payment.reference}`
                                    : ''}
                                {payment.submittedAt
                                    ? ` · Sent ${formatMyt(payment.submittedAt)}`
                                    : ''}
                            </p>
                            {payment.status === 'rejected' && payment.note && (
                                <p className="mt-1 text-xs text-destructive">
                                    Reason: {payment.note}
                                </p>
                            )}
                            {payment.hasReceipt && (
                                <a
                                    href={`/payments/${payment.id}/receipt`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-primary"
                                >
                                    <FileText size={13} /> View proof of payment
                                </a>
                            )}
                            {payment.status === 'verified' && (
                                <a
                                    href={`/payments/${payment.id}/receipt.pdf`}
                                    className="mt-2 ml-4 inline-flex items-center gap-1.5 text-xs font-medium text-primary"
                                >
                                    <FileText size={13} /> Download receipt
                                    (PDF)
                                </a>
                            )}

                            {canVerify &&
                                payment.status === 'pending' &&
                                payment.method !== 'chip' &&
                                (rejecting === payment.id ? (
                                    <div className="mt-3 space-y-2">
                                        <input
                                            value={reason}
                                            onChange={(event) =>
                                                setReason(event.target.value)
                                            }
                                            placeholder="Why is it not accepted?"
                                            maxLength={255}
                                            className="w-full rounded-lg border border-input bg-[var(--field)] px-3 py-2 text-sm focus:outline-none"
                                        />
                                        {error && (
                                            <p className="text-xs text-destructive">
                                                {error}
                                            </p>
                                        )}
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => reject(payment)}
                                                disabled={busy === payment.id}
                                                className="min-h-11 rounded-md border border-input px-3 text-xs font-semibold disabled:opacity-50"
                                            >
                                                Reject payment
                                            </button>
                                            <button
                                                onClick={cancelReject}
                                                className="rounded-lg border border-border px-3 py-1.5 text-xs"
                                            >
                                                Cancel
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="mt-3 flex gap-2">
                                        <button
                                            onClick={() => verify(payment)}
                                            disabled={busy === payment.id}
                                            className="flex min-h-11 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                                        >
                                            <Check size={13} /> Money received,
                                            verify
                                        </button>
                                        <button
                                            onClick={() =>
                                                setRejecting(payment.id)
                                            }
                                            className="flex min-h-11 items-center gap-1.5 rounded-lg border border-destructive/40 px-3 text-xs font-semibold text-destructive"
                                        >
                                            <X size={13} /> Reject
                                        </button>
                                    </div>
                                ))}
                        </li>
                    );
                })}
            </ul>
        </Card>
    );
}
