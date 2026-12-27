import { router, useForm } from '@inertiajs/react';
import { Copy, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { formatRM } from '@/lib/money';

type Order = {
    id: string;
    status: string;
    fulfilment?: 'pickup' | 'delivery';
    owed?: number | null;
    trackingNumber?: string | null;
    dispatchedAt?: string | null;
    dispatchPhotos?: string[];
};

type Props = {
    order: Order;
    pickupCode: string | null;
    canDispatch: boolean;
    canConfirmReceived: boolean;
};

/** tracking.my works out the courier from the number. */
const trackingUrl = (trackingNumber: string) =>
    `https://www.tracking.my/externalcall?tracking_number=${encodeURIComponent(trackingNumber)}`;

/** The customer's pickup code, or everything about a parcel: what was sent and the form to send it. */
export default function HandoverCard({
    order,
    pickupCode,
    canDispatch,
    canConfirmReceived,
}: Props) {
    if (pickupCode && order.fulfilment !== 'delivery') {
        return (
            <Card className="p-5">
                <h2 className="text-sm font-semibold text-foreground">
                    Your pickup code
                </h2>
                <p className="mt-1 font-mono text-4xl font-bold tracking-[0.2em] text-foreground">
                    {pickupCode}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                    Show this at the shop. A friend can collect for you with the
                    same code.
                    {(order.owed ?? 0) > 0 &&
                        ` ${formatRM(order.owed ?? 0)} is still to pay.`}
                </p>
            </Card>
        );
    }

    const sent = order.dispatchedAt && order.trackingNumber;

    if (!sent && !canDispatch) {
        return null;
    }

    return (
        <Card className="space-y-4 p-5">
            {sent && (
                <Parcel
                    order={order}
                    trackingNumber={order.trackingNumber!}
                    canConfirmReceived={canConfirmReceived}
                />
            )}
            {canDispatch && <DispatchForm order={order} />}
        </Card>
    );
}

function Parcel({
    order,
    trackingNumber,
    canConfirmReceived,
}: {
    order: Order;
    trackingNumber: string;
    canConfirmReceived: boolean;
}) {
    const [copied, setCopied] = useState(false);
    const [busy, setBusy] = useState(false);
    const owed = order.owed ?? 0;

    return (
        <div className="space-y-3">
            <div>
                <h2 className="text-sm font-semibold text-foreground">
                    Sent on {order.dispatchedAt}
                </h2>
                <p className="mt-1 font-mono text-xl break-all text-foreground">
                    {trackingNumber}
                </p>
            </div>
            <div className="flex flex-wrap gap-2">
                <a
                    href={trackingUrl(trackingNumber)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary"
                >
                    <ExternalLink size={15} aria-hidden /> Track parcel
                </a>
                <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                        void navigator.clipboard
                            ?.writeText(trackingNumber)
                            .then(() => setCopied(true));
                    }}
                >
                    <Copy size={15} aria-hidden />
                    {copied ? 'Copied' : 'Copy number'}
                </button>
            </div>
            {(order.dispatchPhotos?.length ?? 0) > 0 && (
                <ul className="flex flex-wrap gap-2">
                    {order.dispatchPhotos!.map((src, index) => (
                        <li key={src}>
                            <a href={src} target="_blank" rel="noreferrer">
                                <img
                                    // The number changes when the photos are replaced.
                                    src={`${src}?v=${trackingNumber}`}
                                    alt={`Proof of sending ${index + 1}`}
                                    loading="lazy"
                                    className="size-24 rounded-md border border-border object-cover"
                                />
                            </a>
                        </li>
                    ))}
                </ul>
            )}
            {canConfirmReceived &&
                (owed > 0 ? (
                    <p className="text-sm text-muted-foreground">
                        Pay the remaining {formatRM(owed)}, then you can confirm
                        the parcel arrived.
                    </p>
                ) : (
                    <button
                        type="button"
                        disabled={busy}
                        className="min-h-11 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                        onClick={() => {
                            if (
                                window.confirm(
                                    'Has the parcel arrived? This completes the order.',
                                )
                            ) {
                                setBusy(true);
                                router.post(
                                    `/orders/${order.id}/received`,
                                    {},
                                    {
                                        preserveScroll: true,
                                        onFinish: () => setBusy(false),
                                    },
                                );
                            }
                        }}
                    >
                        I received it
                    </button>
                ))}
        </div>
    );
}

const FIELD =
    'mt-1 block min-h-11 w-full rounded-md border border-input bg-[var(--field)] px-3 text-sm text-foreground';

function DispatchForm({ order }: { order: Order }) {
    const sent = Boolean(order.dispatchedAt);
    const [open, setOpen] = useState(!sent);
    const owed = order.owed ?? 0;
    const form = useForm<{
        tracking_number: string;
        photos: File[];
        unpaid_reason: string;
    }>({
        tracking_number: order.trackingNumber ?? '',
        photos: [],
        unpaid_reason: '',
    });
    // Errors for one photo arrive as photos.0, photos.1 and so on.
    const photoError = Object.entries(form.errors).find(([key]) =>
        key.startsWith('photos'),
    )?.[1];

    if (!open) {
        return (
            <button
                type="button"
                className="btn-secondary self-start"
                onClick={() => setOpen(true)}
            >
                Change tracking number or photos
            </button>
        );
    }

    return (
        <form
            className="max-w-md space-y-3"
            onSubmit={(event) => {
                event.preventDefault();
                form.post(`/orders/${order.id}/dispatch`, {
                    preserveScroll: true,
                    onSuccess: () => {
                        setOpen(false);
                        form.setData('photos', []);
                    },
                });
            }}
        >
            <h2 className="text-sm font-semibold text-foreground">
                {sent ? 'Correct the parcel details' : 'Send the parcel'}
            </h2>
            <label className="block text-sm text-muted-foreground">
                Tracking number
                <input
                    value={form.data.tracking_number}
                    onChange={(event) =>
                        form.setData('tracking_number', event.target.value)
                    }
                    autoCapitalize="characters"
                    maxLength={60}
                    required
                    className={`${FIELD} font-mono`}
                />
            </label>
            {form.errors.tracking_number && (
                <p className="text-sm text-destructive">
                    {form.errors.tracking_number}
                </p>
            )}
            <label className="block text-sm text-muted-foreground">
                Photos of the parcel or courier receipt (up to 3
                {sent ? ', leave empty to keep the current ones' : ''})
                <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    required={!sent}
                    onChange={(event) =>
                        form.setData(
                            'photos',
                            Array.from(event.target.files ?? []),
                        )
                    }
                    className="mt-1 block w-full text-sm file:mr-3 file:min-h-11 file:rounded-md file:border file:border-border file:bg-card file:px-4 file:text-sm file:font-semibold file:text-foreground"
                />
            </label>
            {photoError && (
                <p className="text-sm text-destructive">{photoError}</p>
            )}
            {owed > 0 && (
                <label className="block text-sm text-muted-foreground">
                    {formatRM(owed)} is still to pay. To send it anyway, say why
                    <input
                        value={form.data.unpaid_reason}
                        onChange={(event) =>
                            form.setData('unpaid_reason', event.target.value)
                        }
                        maxLength={255}
                        className={FIELD}
                    />
                </label>
            )}
            {form.errors.unpaid_reason && (
                <p className="text-sm text-destructive">
                    {form.errors.unpaid_reason}
                </p>
            )}
            <button
                type="submit"
                disabled={form.processing}
                className="min-h-11 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
                {form.processing ? 'Sending…' : sent ? 'Save' : 'Mark as sent'}
            </button>
        </form>
    );
}
