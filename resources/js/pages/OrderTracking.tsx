import { Link, router, usePage, usePoll } from '@inertiajs/react';
import {
    Check,
    CheckCircle,
    ChevronLeft,
    Clock,
    CreditCard,
    MessageSquare,
    Package,
    QrCode,
    Scissors,
    Send,
    Star,
    XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { OrderStage } from '@/components/atelier/OrderStage';
import CancelOrderDialog from '@/components/orders/CancelOrderDialog';
import type { Settlement } from '@/components/orders/CancelOrderDialog';
import {
    ChangeHistory,
    ChangeRequestPanel,
    RequestChange,
    isOpen,
} from '@/components/orders/ChangeRequest';
import type {
    Amendable,
    ChangeRequest,
} from '@/components/orders/ChangeRequest';
import DesignPreview, {
    designFileGroups,
} from '@/components/orders/DesignPreview';
import HandoverCard from '@/components/orders/HandoverCard';
import { DueBadge, StatusPill } from '@/components/orders/order-ui';
import PaymentQrDialog from '@/components/orders/PaymentQrDialog';
import type { PaymentQr } from '@/components/orders/PaymentQrDialog';
import PaymentsCard from '@/components/orders/PaymentsCard';
import type { Payment } from '@/components/orders/PaymentsCard';
import RejectOrderDialog from '@/components/orders/RejectOrderDialog';
import { Card } from '@/components/ui/card';
import { formatMyt } from '@/lib/datetime';
import { gsap, motionReduced, useGSAP } from '@/lib/gsap';
import { formatRM } from '@/lib/money';
import { activeSizes, orderNumber, orderTitle } from '@/lib/order-label';
import {
    STATUS_LABEL,
    WHO_CLASS,
    threadIndex,
    waitingOn,
} from '@/lib/order-status';
import { ai } from '@/routes/orders';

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

type Message = {
    id: string;
    sender: 'customer' | 'tailor';
    text: string;
    time: string;
    via?: 'web' | 'whatsapp';
};

type OrderItem = {
    product_id?: string;
    product_name: string;
    sizes: Record<string, number>;
    total_quantity: number;
    base_price: number;
    subtotal: number;
};

type HistoryEntry = {
    from: OrderStatus | null;
    to: OrderStatus;
    at: string | null;
    by_role: string;
    note: string | null;
};

type Order = {
    id: string;
    number?: string | null;
    name?: string | null;
    product: string;
    productId?: string | null;
    modelPath?: string | null;
    customer?: string;
    quantity: number;
    size: string;
    total: number;
    deposit: number;
    date: string;
    deliveryDate: string;
    status: OrderStatus;
    notes: string | null;
    rejectionReason?: string | null;
    customerPhone?: string | null;
    organisation?: string | null;
    fulfilment?: 'pickup' | 'delivery';
    deliveryAddress?: string | null;
    deliveryFee?: number;
    cancellationReason?: string | null;
    cancelledBy?: 'customer' | 'tailor' | null;
    refundDue?: number;
    refundedAt?: string | null;
    forfeited?: number;
    history?: HistoryEntry[];
    hasDesign: boolean;
    items?: OrderItem[] | null;
    remaining?: number | null;
    owed?: number | null;
    paid?: number | null;
    remaining_balance?: number | null;
    due_date?: string | null;
    designPreview?: string | null;
    designColor?: string | null;
    designSheet?: boolean;
    designPrint?: string | null;
    designFront?: string | null;
    designBack?: string | null;
    designVector?: string | null;
    designLayout?: string | null;
    designPanels?: Array<{ id: string; label: string; path: string }> | null;
    trackingNumber?: string | null;
    dispatchedAt?: string | null;
    dispatchPhotos?: string[];
    changeRequest?: 'pending' | 'awaiting_customer' | null;
};

type Viewer = {
    role: 'customer' | 'tailor';
    canDecide: boolean;
    canPayDeposit: boolean;
    canPayBalance: boolean;
    canVerifyPayments: boolean;
    canRecordCash: boolean;
    canEdit: boolean;
    documentTitle: 'Quotation' | 'Invoice';
    canCancel: boolean;
    cancelNeedsSettlement: boolean;
    advanceTo: OrderStatus | null;
    canShowPaymentQr: boolean;
    canDispatch: boolean;
    canConfirmReceived: boolean;
};

const DEPOSIT_RECORDED: OrderStatus[] = [
    'deposit_paid',
    'in_production',
    'quality_check',
    'ready',
    'completed',
];

const TIMELINE_STEPS: {
    key: OrderStatus;
    label: string;
    icon: React.ReactNode;
}[] = [
    { key: 'pending', label: 'Pending Review', icon: <Clock size={14} /> },
    { key: 'accepted', label: 'Accepted', icon: <Check size={14} /> },
    {
        key: 'deposit_paid',
        label: 'Deposit Paid',
        icon: <CreditCard size={14} />,
    },
    {
        key: 'in_production',
        label: 'In Production',
        icon: <Scissors size={14} />,
    },
    {
        key: 'quality_check',
        label: 'Quality Check',
        icon: <CheckCircle size={14} />,
    },
    {
        key: 'ready',
        label: 'Ready for Collection',
        icon: <Package size={14} />,
    },
    { key: 'completed', label: 'Completed', icon: <Star size={14} /> },
];

const STEP_ORDER: OrderStatus[] = [
    'pending',
    'accepted',
    'deposit_paid',
    'in_production',
    'quality_check',
    'ready',
    'completed',
];

function getOrderItems(order: Order): OrderItem[] {
    if (order.items && order.items.length > 0) {
        return order.items.map((item) => ({
            product_id: item.product_id,
            product_name: item.product_name,
            sizes: typeof item.sizes === 'object' ? item.sizes : {},
            total_quantity: item.total_quantity,
            base_price: item.base_price,
            subtotal: item.subtotal,
        }));
    }

    return [
        {
            product_name: order.product,
            sizes: {},
            total_quantity: order.quantity,
            base_price: order.quantity > 0 ? order.total / order.quantity : 0,
            subtotal: order.total,
        },
    ];
}

function getRemainingBalance(order: Order) {
    if (typeof order.owed === 'number') {
        return order.owed;
    }

    if (typeof order.remaining === 'number') {
        return order.remaining;
    }

    if (typeof order.remaining_balance === 'number') {
        return order.remaining_balance;
    }

    return order.total - order.deposit;
}

export default function OrderTracking() {
    const {
        order,
        messages = [],
        payments = [],
        viewer,
        pickupCode = null,
        paymentQr = null,
        amendments = [],
        amendable = null,
    } = usePage<{
        amendments?: ChangeRequest[];
        amendable?: Amendable | null;
        order?: Order;
        messages?: Message[];
        payments?: Payment[];
        viewer?: Viewer;
        pickupCode?: string | null;
        paymentQr?: PaymentQr | null;
    }>().props;
    const [qrOpen, setQrOpen] = useState(false);
    const [newMsg, setNewMsg] = useState('');
    const [sending, setSending] = useState(false);
    const [sendError, setSendError] = useState('');
    const [rejectOpen, setRejectOpen] = useState(false);
    const [cancelOpen, setCancelOpen] = useState(false);
    const [deliveryFee, setDeliveryFee] = useState('');
    const [cancelError, setCancelError] = useState<string | null>(null);
    const [deciding, setDeciding] = useState(false);
    const [reason, setReason] = useState('');
    const [needReason, setNeedReason] = useState(false);
    const pageRef = useRef<HTMLDivElement>(null);
    const threadRef = useRef<HTMLDivElement>(null);

    useGSAP(
        () => {
            if (motionReduced()) {
                return;
            }

            gsap.from('[data-step]', {
                x: -8,
                opacity: 0,
                duration: 0.3,
                stagger: 0.04,
                ease: 'power2.out',
                clearProps: 'transform,opacity',
            });
        },
        { scope: pageRef },
    );

    // Every 2 seconds, so a WhatsApp reply shows up without a refresh. Pauses while the tab is hidden.
    usePoll(
        2000,
        {
            only: [
                'messages',
                'order',
                'payments',
                'viewer',
                'pickupCode',
                'paymentQr',
                'amendments',
                'amendable',
            ],
        },
        { keepAlive: false },
    );

    useEffect(() => {
        if (threadRef.current) {
            threadRef.current.scrollTop = threadRef.current.scrollHeight;
        }
    }, [messages.length]);

    if (!order || !viewer) {
        return (
            <div className="space-y-5">
                <button
                    onClick={() => router.visit('/my-orders')}
                    className="flex items-center gap-2 text-sm font-medium text-primary"
                >
                    <ChevronLeft size={16} /> Back to orders
                </button>
                <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                    This order could not be found. Go back to your orders and
                    pick it from the list.
                </div>
            </div>
        );
    }

    const currentStepIdx = STEP_ORDER.indexOf(order.status);
    const history = order.history ?? [];
    // The latest time each status was reached, in Malaysia time.
    const reachedAt: Partial<Record<OrderStatus, string>> = {};

    for (const entry of history) {
        reachedAt[entry.to] = formatMyt(entry.at);
    }

    const rejectedAt = reachedAt.rejected ?? null;
    const depositRecorded = DEPOSIT_RECORDED.includes(order.status);
    const reference = orderNumber(order);
    const title = orderTitle(order);

    const goBack = () => {
        if (viewer.role === 'tailor') {
            router.visit(
                order.status === 'pending' ? '/incoming' : '/all-orders',
            );

            return;
        }

        router.visit('/my-orders');
    };

    const sendMsg = () => {
        if (!newMsg.trim() || sending) {
            return;
        }

        setSending(true);
        setSendError('');
        router.post(
            `/orders/${order.id}/messages`,
            { body: newMsg },
            {
                preserveScroll: true,
                onSuccess: () => setNewMsg(''),
                onError: () => setSendError('The message could not be sent.'),
                onFinish: () => setSending(false),
            },
        );
    };

    // Tailor: move the job one step. Completing it before it is paid in full needs a reason.
    const advance = () => {
        setDeciding(true);
        router.post(
            `/all-orders/${encodeURIComponent(order.id)}/status`,
            {
                status: viewer.advanceTo,
                ...(reason.trim() ? { override_reason: reason.trim() } : {}),
            },
            {
                preserveScroll: true,
                onError: (errors) => {
                    if (errors.override_reason) {
                        setNeedReason(true);
                    }
                },
                onFinish: () => setDeciding(false),
            },
        );
    };

    const accept = () => {
        setDeciding(true);
        router.post(
            `/incoming/${encodeURIComponent(order.id)}/accept`,
            order.fulfilment === 'delivery' && deliveryFee.trim() !== ''
                ? { delivery_fee: deliveryFee.trim() }
                : {},
            {
                preserveScroll: true,
                onFinish: () => setDeciding(false),
            },
        );
    };

    const recordCash = () => {
        const kind = order.status === 'ready' ? 'balance' : 'deposit';

        if (
            window.confirm(
                `Record the ${kind} as received in cash? It counts as paid straight away.`,
            )
        ) {
            router.post(
                `/orders/${encodeURIComponent(order.id)}/payments/record`,
                { kind },
                { preserveScroll: true },
            );
        }
    };

    const showQr = () => {
        router.post(
            `/orders/${encodeURIComponent(order.id)}/payments/qr`,
            {},
            { preserveScroll: true, onSuccess: () => setQrOpen(true) },
        );
    };

    const reject = (reason: string, notes: string) => {
        setDeciding(true);
        router.post(
            `/incoming/${encodeURIComponent(order.id)}/reject`,
            { reason, notes },
            {
                preserveScroll: true,
                onSuccess: () => setRejectOpen(false),
                onFinish: () => setDeciding(false),
            },
        );
    };

    const cancel = (reason: string, settlement: Settlement | null) => {
        setDeciding(true);
        setCancelError(null);
        router.post(
            `/orders/${encodeURIComponent(order.id)}/cancel`,
            { reason, settlement },
            {
                preserveScroll: true,
                onSuccess: () => setCancelOpen(false),
                onError: (errors) =>
                    setCancelError(
                        errors.settlement ??
                            errors.reason ??
                            'The order could not be cancelled.',
                    ),
                onFinish: () => setDeciding(false),
            },
        );
    };

    const items = getOrderItems(order);
    // A delivery order that is ready waits for the shop to send it, then for it to arrive.
    const delivering =
        order.status === 'ready' && order.fulfilment === 'delivery';
    const openRequest = amendments.find(isOpen);
    // An open request holds back the next production step until it is settled.
    const held =
        !!openRequest &&
        (viewer.advanceTo === 'in_production' ||
            viewer.advanceTo === 'quality_check');
    const waiting =
        openRequest?.status === 'pending' && viewer.role === 'tailor'
            ? { who: 'you' as const, text: 'Answer the change request' }
            : delivering && viewer.role === 'tailor'
              ? order.dispatchedAt
                  ? { who: 'other' as const, text: 'Sent. Waiting to arrive' }
                  : { who: 'you' as const, text: 'Send the parcel' }
              : waitingOn(order.status, viewer.role);
    const handover = (
        <HandoverCard
            order={order}
            pickupCode={pickupCode}
            canDispatch={viewer.canDispatch}
            canConfirmReceived={viewer.canConfirmReceived}
        />
    );

    return (
        <div ref={pageRef} className="space-y-5">
            <header className="space-y-4">
                <div className="flex items-start gap-2">
                    <button
                        type="button"
                        onClick={goBack}
                        aria-label="Back"
                        className="flex size-11 flex-shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
                    >
                        <ChevronLeft size={20} aria-hidden />
                    </button>
                    <div className="min-w-0 flex-1">
                        <p className="font-mono text-xs text-muted-foreground">
                            {reference} · placed {order.date}
                            {viewer.role === 'tailor' && order.customer
                                ? ` · ${order.customer}`
                                : ''}
                        </p>
                        <h1 className="font-display text-2xl leading-tight font-bold">
                            {title}
                        </h1>
                    </div>
                    <StatusPill status={order.status} role={viewer.role} />
                </div>

                {viewer.role === 'customer' && handover}

                {viewer.role === 'customer' && openRequest && (
                    <ChangeRequestPanel
                        key={`${openRequest.id}-${openRequest.status}`}
                        request={openRequest}
                        role="customer"
                        delivery={order.fulfilment === 'delivery'}
                    />
                )}

                {viewer.role === 'customer' ? (
                    <OrderStage
                        order={{
                            ...order,
                            owed: order.owed ?? 0,
                            paid: order.paid ?? 0,
                        }}
                        reachedAt={reachedAt}
                    />
                ) : (
                    <div
                        className={`flex flex-col gap-3 rounded-md p-4 sm:flex-row sm:items-center sm:justify-between ${WHO_CLASS[waiting.who]}`}
                    >
                        <div>
                            <p className="text-xs font-semibold tracking-wider uppercase">
                                {waiting.who === 'you'
                                    ? 'Your move'
                                    : waiting.who === 'other'
                                      ? 'Waiting'
                                      : 'Finished'}
                            </p>
                            <p className="font-display text-xl font-semibold">
                                {waiting.text}
                                {viewer.canPayDeposit &&
                                    ` · ${formatRM(Math.max(0, order.deposit - (order.paid ?? 0)))}`}
                                {viewer.canPayBalance &&
                                    ` · ${formatRM(order.owed ?? 0)}`}
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {(viewer.canPayDeposit || viewer.canPayBalance) && (
                                <Link
                                    href={`/orders/${order.id}/checkout`}
                                    className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground"
                                >
                                    <CreditCard size={15} aria-hidden />
                                    {viewer.canPayDeposit
                                        ? 'Pay the deposit'
                                        : 'Pay the balance'}
                                </Link>
                            )}
                            {viewer.canDecide &&
                                order.fulfilment === 'delivery' && (
                                    <label className="flex items-center gap-2 text-sm">
                                        Delivery fee RM
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={deliveryFee}
                                            onChange={(e) =>
                                                setDeliveryFee(e.target.value)
                                            }
                                            placeholder="0.00"
                                            className="min-h-11 w-24 rounded-md border border-input bg-card px-2 text-sm text-foreground"
                                        />
                                    </label>
                                )}
                            {viewer.canDecide && (
                                <>
                                    <button
                                        type="button"
                                        onClick={accept}
                                        disabled={deciding}
                                        className="min-h-11 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                                    >
                                        Accept
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setRejectOpen(true)}
                                        disabled={deciding}
                                        className="min-h-11 rounded-md border border-current bg-card px-5 text-sm font-semibold text-foreground disabled:opacity-50"
                                    >
                                        Reject
                                    </button>
                                </>
                            )}
                            {viewer.advanceTo && (
                                <>
                                    {needReason && (
                                        <input
                                            value={reason}
                                            onChange={(e) =>
                                                setReason(e.target.value)
                                            }
                                            aria-label="Why complete it before it is paid in full"
                                            placeholder="Why complete it unpaid?"
                                            className="min-h-11 w-56 rounded-md border border-input bg-card px-3 text-sm text-foreground"
                                        />
                                    )}
                                    <button
                                        type="button"
                                        onClick={advance}
                                        disabled={deciding || held}
                                        className="min-h-11 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                                    >
                                        Move to {STATUS_LABEL[viewer.advanceTo]}
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                )}

                {viewer.role === 'tailor' && openRequest && (
                    <ChangeRequestPanel
                        key={`${openRequest.id}-${openRequest.status}`}
                        request={openRequest}
                        role="tailor"
                        delivery={order.fulfilment === 'delivery'}
                    />
                )}

                {amendable && (
                    <RequestChange orderId={order.id} amendable={amendable} />
                )}

                {viewer.role === 'tailor' && (
                    <>
                        {order.status === 'ready' && (order.owed ?? 0) > 0 && (
                            <div className="flex flex-wrap items-center gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-4">
                                <p className="mr-auto text-sm font-semibold text-foreground">
                                    {formatRM(order.owed ?? 0)} still to pay.{' '}
                                    {order.dispatchedAt
                                        ? 'The parcel has already been sent.'
                                        : 'Take it before the order leaves the shop.'}
                                </p>
                                {viewer.canShowPaymentQr && (
                                    <button
                                        type="button"
                                        onClick={showQr}
                                        className="btn-secondary"
                                    >
                                        <QrCode size={15} aria-hidden /> Show
                                        payment QR
                                    </button>
                                )}
                            </div>
                        )}
                        {handover}
                    </>
                )}

                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-md border border-border bg-card p-4 sm:grid-cols-4">
                    <div>
                        <dt className="text-xs text-muted-foreground">Total</dt>
                        <dd className="font-mono text-lg">
                            {formatRM(order.total)}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">
                            Paid so far
                        </dt>
                        <dd className="font-mono text-lg">
                            {formatRM(order.paid ?? 0)}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">
                            Still to pay
                        </dt>
                        <dd className="font-mono text-lg">
                            {order.status === 'cancelled' ||
                            order.status === 'rejected'
                                ? '—'
                                : formatRM(order.owed ?? 0)}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">Due</dt>
                        <dd>
                            <DueBadge
                                due={order.due_date}
                                status={order.status}
                            />
                        </dd>
                    </div>
                </dl>

                <div className="flex flex-wrap items-center gap-2">
                    <a
                        href={`/orders/${order.id}/invoice.pdf`}
                        className="btn-secondary"
                    >
                        Download {viewer.documentTitle.toLowerCase()} (PDF)
                    </a>
                    {/* At ready the balance notice above has the button. */}
                    {viewer.canShowPaymentQr && order.status !== 'ready' && (
                        <button
                            type="button"
                            onClick={showQr}
                            className="btn-secondary"
                        >
                            <QrCode size={15} aria-hidden /> Show payment QR
                        </button>
                    )}
                    {viewer.canRecordCash && (
                        <button
                            type="button"
                            onClick={recordCash}
                            className="btn-secondary"
                        >
                            <CreditCard size={15} aria-hidden /> Record cash
                            received
                        </button>
                    )}
                    {viewer.canCancel && (
                        <button
                            type="button"
                            onClick={() => setCancelOpen(true)}
                            disabled={deciding}
                            className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-md border border-destructive/40 px-4 text-sm font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50"
                        >
                            <XCircle size={15} aria-hidden />
                            Cancel order
                        </button>
                    )}
                </div>
            </header>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <div className="space-y-4 lg:col-span-2">
                    {/* The customer's panel above already shows the thread with times, unless the order is off it. */}
                    {(viewer.role !== 'customer' ||
                        threadIndex(order.status) < 0) && (
                        <Card className="p-5">
                            <h3 className="mb-5 text-sm font-semibold text-foreground">
                                Order Progress
                            </h3>
                            {order.status === 'cancelled' ? (
                                <div className="flex items-start gap-3 rounded-lg border border-border bg-muted p-4">
                                    <XCircle
                                        size={20}
                                        className="mt-0.5 text-muted-foreground"
                                    />
                                    <div>
                                        <p className="text-sm font-semibold text-foreground">
                                            Order cancelled
                                            {order.cancelledBy
                                                ? ` by the ${order.cancelledBy === 'tailor' ? 'shop' : 'customer'}`
                                                : ''}
                                        </p>
                                        {order.cancellationReason && (
                                            <p className="mt-0.5 text-xs text-muted-foreground">
                                                Reason:{' '}
                                                {order.cancellationReason}
                                            </p>
                                        )}
                                        {Number(order.refundDue ?? 0) > 0 && (
                                            <p className="mt-0.5 text-xs text-muted-foreground">
                                                {order.refundedAt
                                                    ? 'Refunded'
                                                    : 'Refund due'}
                                                :{' '}
                                                {formatRM(
                                                    Number(order.refundDue),
                                                )}
                                                {order.refundedAt
                                                    ? ` on ${order.refundedAt}`
                                                    : ''}
                                            </p>
                                        )}
                                        {viewer.role === 'tailor' &&
                                            Number(order.refundDue ?? 0) > 0 &&
                                            !order.refundedAt && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (
                                                            window.confirm(
                                                                'Mark this refund as paid back? Do this after the money has gone to the customer.',
                                                            )
                                                        ) {
                                                            router.post(
                                                                `/orders/${encodeURIComponent(order.id)}/refund-paid`,
                                                                {},
                                                                {
                                                                    preserveScroll: true,
                                                                },
                                                            );
                                                        }
                                                    }}
                                                    className="mt-2 btn-secondary"
                                                >
                                                    Mark refund as paid
                                                </button>
                                            )}
                                        {Number(order.forfeited ?? 0) > 0 && (
                                            <p className="mt-0.5 text-xs text-muted-foreground">
                                                Payment kept by the shop:{' '}
                                                {formatRM(
                                                    Number(order.forfeited),
                                                )}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            ) : order.status === 'rejected' ? (
                                <div className="flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4">
                                    <div className="flex items-center gap-3">
                                        <XCircle
                                            size={20}
                                            className="text-destructive"
                                        />
                                        <div>
                                            <p className="text-sm font-semibold text-destructive">
                                                Order Rejected
                                            </p>
                                            <p className="mt-0.5 text-xs text-destructive">
                                                {order.rejectionReason
                                                    ? `Reason: ${order.rejectionReason}`
                                                    : 'Review the notes and resubmit if this is your order.'}
                                            </p>
                                            {rejectedAt && (
                                                <p className="mt-0.5 text-[11px] text-destructive/70">
                                                    {rejectedAt}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    {viewer.canEdit && (
                                        <button
                                            onClick={() =>
                                                router.visit(
                                                    `/orders/${order.id}/edit`,
                                                )
                                            }
                                            className="min-h-11 self-start rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
                                        >
                                            Edit & Resubmit
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="relative">
                                    <div className="absolute top-4 bottom-4 left-4 w-0.5 bg-border" />
                                    <div className="space-y-4">
                                        {TIMELINE_STEPS.map((step, idx) => {
                                            const done = idx < currentStepIdx;
                                            const active =
                                                idx === currentStepIdx;

                                            return (
                                                <div
                                                    key={step.key}
                                                    data-step
                                                    className="relative flex items-center gap-4"
                                                >
                                                    <div
                                                        className={`z-10 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border-2 ${
                                                            done
                                                                ? 'border-primary bg-primary text-primary-foreground'
                                                                : active
                                                                  ? 'border-primary bg-card text-primary'
                                                                  : 'border-border bg-card text-muted-foreground'
                                                        }`}
                                                    >
                                                        {done ? (
                                                            <Check size={14} />
                                                        ) : (
                                                            step.icon
                                                        )}
                                                    </div>
                                                    <div className="flex-1">
                                                        <p
                                                            className={`text-sm font-medium ${active ? 'text-primary' : done ? 'text-foreground' : 'text-muted-foreground'}`}
                                                        >
                                                            {step.key ===
                                                                'ready' &&
                                                            order.dispatchedAt
                                                                ? 'Sent out'
                                                                : step.label}
                                                        </p>
                                                        {reachedAt[
                                                            step.key
                                                        ] && (
                                                            <p className="text-[11px] text-muted-foreground">
                                                                {
                                                                    reachedAt[
                                                                        step.key
                                                                    ]
                                                                }
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                            {viewer.canEdit && order.status === 'pending' && (
                                <button
                                    onClick={() =>
                                        router.visit(`/orders/${order.id}/edit`)
                                    }
                                    className="mt-4 text-sm font-medium text-primary"
                                >
                                    Edit order
                                </button>
                            )}
                        </Card>
                    )}

                    <PaymentsCard
                        payments={payments}
                        canVerify={viewer.canVerifyPayments}
                    />

                    <ChangeHistory
                        requests={amendments.filter((r) => !isOpen(r))}
                    />

                    {viewer.role === 'tailor' && history.length > 0 && (
                        <Card className="p-5">
                            <h3 className="mb-3 text-sm font-semibold text-foreground">
                                Status history
                            </h3>
                            <ol className="space-y-2">
                                {history.map((entry, index) => (
                                    <li
                                        key={`${entry.to}-${index}`}
                                        className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs"
                                    >
                                        <span className="font-medium text-foreground">
                                            {entry.from
                                                ? `${STATUS_LABEL[entry.from] ?? entry.from} → `
                                                : ''}
                                            {STATUS_LABEL[entry.to] ?? entry.to}
                                            <span className="ml-1.5 font-normal text-muted-foreground">
                                                by {entry.by_role}
                                            </span>
                                        </span>
                                        <span className="text-muted-foreground">
                                            {formatMyt(entry.at)}
                                        </span>
                                        {entry.note && (
                                            <span className="basis-full text-muted-foreground">
                                                {entry.note}
                                            </span>
                                        )}
                                    </li>
                                ))}
                            </ol>
                        </Card>
                    )}

                    <Card className="flex h-[380px] flex-col">
                        <div className="flex flex-shrink-0 items-center gap-3 border-b border-border px-5 py-3.5">
                            <MessageSquare size={16} className="text-primary" />
                            <h3 className="text-sm font-semibold text-foreground">
                                Conversation
                            </h3>
                        </div>
                        <div
                            ref={threadRef}
                            className="flex-1 space-y-3 overflow-y-auto px-5 py-4"
                        >
                            {messages.length === 0 ? (
                                <div className="flex h-full flex-col items-center justify-center text-center">
                                    <MessageSquare
                                        size={28}
                                        className="mb-2 text-muted-foreground"
                                    />
                                    <p className="text-sm text-muted-foreground">
                                        No messages yet.
                                    </p>
                                </div>
                            ) : (
                                messages.map((msg) => {
                                    const mine = msg.sender === viewer.role;

                                    return (
                                        <div
                                            key={msg.id}
                                            className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                                        >
                                            <div
                                                className={`max-w-xs rounded-lg px-4 py-2.5 ${mine ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}
                                            >
                                                <p
                                                    className={`text-[11px] font-medium ${mine ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}
                                                >
                                                    {mine
                                                        ? 'You'
                                                        : msg.sender ===
                                                            'tailor'
                                                          ? 'Tailor'
                                                          : 'Customer'}
                                                </p>
                                                <p className="text-sm leading-relaxed">
                                                    {msg.text}
                                                </p>
                                                <p
                                                    className={`mt-1 text-xs ${mine ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}
                                                >
                                                    {msg.time}
                                                    {msg.via === 'whatsapp' &&
                                                        ' · via WhatsApp'}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                        <div className="flex-shrink-0 px-4 pb-4">
                            <div className="flex gap-2">
                                <input
                                    value={newMsg}
                                    onChange={(event) =>
                                        setNewMsg(event.target.value)
                                    }
                                    onKeyDown={(event) =>
                                        event.key === 'Enter' && sendMsg()
                                    }
                                    placeholder="Type a message..."
                                    className="flex-1 rounded-lg border border-input bg-[var(--field)] px-3.5 py-2 text-sm focus:outline-none"
                                />
                                <button
                                    onClick={sendMsg}
                                    disabled={sending || !newMsg.trim()}
                                    className="rounded-lg bg-primary p-2 text-primary-foreground disabled:opacity-40"
                                >
                                    <Send size={16} />
                                </button>
                            </div>
                            {sendError && (
                                <p className="mt-2 text-xs text-destructive">
                                    {sendError}
                                </p>
                            )}
                        </div>
                    </Card>
                </div>

                <div className="space-y-4">
                    <Card className="p-4">
                        <h3 className="mb-3 text-sm font-semibold text-foreground">
                            Order Details
                        </h3>
                        <div className="space-y-2.5 text-sm">
                            {items.map((item, idx) => {
                                const sizes = activeSizes(item.sizes);

                                return (
                                    <div
                                        key={idx}
                                        className="space-y-2 rounded-lg border border-border bg-muted/50 p-3"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <p className="text-sm font-medium text-foreground">
                                                {item.product_name}
                                            </p>
                                            <span className="text-xs font-semibold text-primary">
                                                {item.total_quantity}×
                                            </span>
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            {formatRM(
                                                Number(item.subtotal) || 0,
                                            )}
                                        </p>
                                        {sizes.length > 0 && (
                                            <div className="flex flex-wrap gap-1.5">
                                                {sizes.map(({ size, qty }) => (
                                                    <span
                                                        key={size}
                                                        className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium"
                                                    >
                                                        <span className="text-muted-foreground">
                                                            {size}
                                                        </span>
                                                        <span className="text-primary">
                                                            ×{qty}
                                                        </span>
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </Card>

                    <Card className="p-4">
                        <h3 className="mb-3 text-sm font-semibold text-foreground">
                            {viewer.role === 'tailor'
                                ? 'Customer & delivery'
                                : 'Pickup or delivery'}
                        </h3>
                        <div className="space-y-1.5 text-sm">
                            {viewer.role === 'tailor' && (
                                <>
                                    <p className="font-medium text-foreground">
                                        {order.customer}
                                        {order.organisation
                                            ? ` · ${order.organisation}`
                                            : ''}
                                    </p>
                                    {order.customerPhone && (
                                        <p className="text-muted-foreground">
                                            <a
                                                href={`tel:${order.customerPhone}`}
                                                className="underline"
                                            >
                                                {order.customerPhone}
                                            </a>
                                        </p>
                                    )}
                                </>
                            )}
                            <p className="text-muted-foreground">
                                {order.fulfilment === 'delivery'
                                    ? 'Delivery'
                                    : 'Collect from the shop'}
                            </p>
                            {order.fulfilment === 'delivery' &&
                                order.deliveryAddress && (
                                    <p className="whitespace-pre-wrap text-muted-foreground">
                                        {order.deliveryAddress}
                                    </p>
                                )}
                        </div>
                    </Card>

                    <Card className="p-4">
                        <h3 className="mb-3 text-sm font-semibold text-foreground">
                            Financial Summary
                        </h3>
                        <div className="space-y-2.5 text-sm">
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">
                                    Total Amount
                                </span>
                                <span className="font-medium text-foreground">
                                    {formatRM(order.total)}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">
                                    {depositRecorded
                                        ? 'Deposit paid'
                                        : 'Deposit due'}
                                </span>
                                <span className="font-medium text-foreground">
                                    {formatRM(order.deposit)}
                                </span>
                            </div>
                            {Number(order.deliveryFee ?? 0) > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">
                                        Delivery fee (included in total)
                                    </span>
                                    <span className="font-medium text-foreground">
                                        {formatRM(Number(order.deliveryFee))}
                                    </span>
                                </div>
                            )}
                            <div className="my-1 h-px bg-border" />
                            <div className="flex justify-between">
                                <span className="font-medium text-muted-foreground">
                                    Still to pay
                                </span>
                                <span className="font-semibold text-foreground">
                                    {formatRM(getRemainingBalance(order))}
                                </span>
                            </div>
                        </div>
                    </Card>

                    {order.hasDesign && (
                        <Card className="p-4">
                            <h3 className="mb-3 text-sm font-semibold text-foreground">
                                Design
                            </h3>
                            <DesignPreview
                                src={order.designPreview}
                                mockup={{
                                    color: order.designColor ?? '#ffffff',
                                    sheet: order.designSheet ?? false,
                                    modelPath: order.modelPath,
                                }}
                                label={`${reference} design`}
                                groups={designFileGroups(
                                    order,
                                    viewer.role === 'tailor'
                                        ? ai.url(order.id)
                                        : null,
                                )}
                            />
                        </Card>
                    )}

                    {order.notes && (
                        <Card className="p-4">
                            <h3 className="mb-2 text-sm font-semibold text-foreground">
                                Special Instructions
                            </h3>
                            <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                                {order.notes}
                            </p>
                        </Card>
                    )}
                </div>
            </div>

            {viewer.role === 'tailor' && (
                <PaymentQrDialog
                    open={qrOpen}
                    onClose={() => setQrOpen(false)}
                    orderId={order.id}
                    qr={paymentQr}
                    paid={
                        payments.filter((p) => p.method === 'chip').at(-1)
                            ?.status === 'verified'
                    }
                />
            )}
            <CancelOrderDialog
                open={cancelOpen}
                byTailor={viewer.role === 'tailor'}
                needsSettlement={viewer.cancelNeedsSettlement}
                busy={deciding}
                error={cancelError}
                onClose={() => setCancelOpen(false)}
                onConfirm={cancel}
            />
            <RejectOrderDialog
                open={rejectOpen}
                busy={deciding}
                onClose={() => setRejectOpen(false)}
                onConfirm={reject}
            />
        </div>
    );
}
