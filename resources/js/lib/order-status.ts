/** One place for what an order status means to each person: its label, who it is waiting on, and how late it is. */

export type OrderStatus =
    | 'pending'
    | 'accepted'
    | 'deposit_paid'
    | 'in_production'
    | 'quality_check'
    | 'ready'
    | 'completed'
    | 'rejected'
    | 'cancelled';

export type Role = 'customer' | 'tailor';

/** you = the viewer must act, other = waiting on the other side, done = finished well, off = called off. */
export type Who = 'you' | 'other' | 'done' | 'off';

export const STATUS_LABEL: Record<OrderStatus, string> = {
    pending: 'New',
    accepted: 'Accepted',
    deposit_paid: 'Deposit paid',
    in_production: 'In production',
    quality_check: 'Quality check',
    ready: 'Ready',
    completed: 'Completed',
    rejected: 'Rejected',
    cancelled: 'Cancelled',
};

/** The board and the dashboard list active work in this order. */
export const FLOW: OrderStatus[] = [
    'pending',
    'accepted',
    'deposit_paid',
    'in_production',
    'quality_check',
    'ready',
    'completed',
];

/** The seven stops of a normal order, in the words a customer sees, with a short form for tight rows. */
export const THREAD: { status: OrderStatus; label: string; short: string }[] = [
    { status: 'pending', label: 'Sent', short: 'Sent' },
    { status: 'accepted', label: 'Accepted', short: 'Accepted' },
    { status: 'deposit_paid', label: 'Deposit in', short: 'Deposit' },
    { status: 'in_production', label: 'Being sewn', short: 'Sewing' },
    { status: 'quality_check', label: 'Quality check', short: 'Checking' },
    { status: 'ready', label: 'Ready to collect', short: 'Ready' },
    { status: 'completed', label: 'Collected', short: 'Collected' },
];

/** The stops for one order. An order that is delivered ends at the customer's door, not at the shop. */
export function threadStops(fulfilment?: string): typeof THREAD {
    if (fulfilment !== 'delivery') {
        return THREAD;
    }

    return THREAD.map((stop) =>
        stop.status === 'ready'
            ? { ...stop, label: 'Ready to deliver' }
            : stop.status === 'completed'
              ? { ...stop, label: 'Delivered', short: 'Delivered' }
              : stop,
    );
}

/** Where an order sits on THREAD, or -1 for rejected, cancelled or an unknown status. */
export function threadIndex(status: string): number {
    return THREAD.findIndex((stop) => stop.status === status);
}

/** How much of the garment is made at each stage (0 to 1), for the 3D build view on the tracking page. */
const MADE: Partial<Record<OrderStatus, number>> = {
    accepted: 0.04,
    deposit_paid: 0.15,
    in_production: 0.58,
    quality_check: 0.9,
    ready: 1,
    completed: 1,
};

export function madeFraction(status: string): number {
    return MADE[status as OrderStatus] ?? 0;
}

const CUSTOMER: Record<OrderStatus, [Who, string]> = {
    pending: ['other', 'Waiting for the shop to review'],
    accepted: ['you', 'Pay the deposit'],
    deposit_paid: ['other', 'Waiting for the shop to start'],
    in_production: ['other', 'Being made'],
    quality_check: ['other', 'Being checked'],
    ready: ['you', 'Collect it and pay the balance'],
    completed: ['done', 'Collected'],
    rejected: ['you', 'Edit and send it again'],
    cancelled: ['off', 'Cancelled'],
};

const TAILOR: Record<OrderStatus, [Who, string]> = {
    pending: ['you', 'Accept or reject'],
    accepted: ['other', 'Waiting for the customer’s deposit'],
    deposit_paid: ['you', 'Start production'],
    in_production: ['you', 'Finish and send to quality check'],
    quality_check: ['you', 'Check it and mark ready'],
    ready: ['other', 'Waiting for the customer to collect'],
    completed: ['done', 'Collected'],
    rejected: ['other', 'Waiting for the customer to resubmit'],
    cancelled: ['off', 'Cancelled'],
};

/** What the wording needs to know about an order besides its status. */
export type Standing = {
    status: string;
    /** Ringgit still to pay, counting only payments the shop has confirmed. */
    owed?: number;
    fulfilment?: string;
    /** A payment that does not count yet: `shop` is waiting for the shop to confirm it, `online` was started and not finished. */
    paymentPending?: 'shop' | 'online' | null;
    /** The day a delivery order was handed to the courier, or null while it is still at the shop. */
    dispatchedAt?: string | null;
    /** An open change request: `pending` waits for the shop, `awaiting_customer` for the customer. */
    changeRequest?: 'pending' | 'awaiting_customer' | null;
};

/** Where the status alone would give the wrong answer: a payment on its way, a paid balance, or a delivery. */
function exception(order: Standing, role: Role): [Who, string] | null {
    const tailor = role === 'tailor';
    const delivery = order.fulfilment === 'delivery';

    // The order is held until a change request is settled, so that comes before anything else.
    if (order.changeRequest === 'awaiting_customer') {
        return tailor
            ? ['other', 'Waiting for the customer to answer the new terms']
            : ['you', 'Answer the shop’s new terms'];
    }

    if (order.changeRequest === 'pending' && tailor) {
        return ['you', 'Answer the change request'];
    }

    if (order.status === 'accepted' || order.status === 'ready') {
        if (order.paymentPending === 'shop') {
            return tailor
                ? ['you', 'Check the payment and confirm it']
                : ['other', 'Waiting for the shop to confirm your payment'];
        }

        if (order.paymentPending === 'online' && !tailor) {
            return ['you', 'Finish your online payment'];
        }
    }

    if (order.status === 'completed' && delivery) {
        return ['done', 'Delivered'];
    }

    if (order.status !== 'ready') {
        return null;
    }

    // A parcel can leave before it is paid, when the shop gave a reason.
    if (delivery && order.dispatchedAt) {
        return order.owed === 0
            ? [
                  'other',
                  tailor ? 'Sent. Waiting to arrive' : 'On its way to you',
              ]
            : tailor
              ? ['other', 'Sent. Waiting for the balance']
              : ['you', 'On its way. Pay the balance'];
    }

    if (order.owed === 0) {
        return tailor
            ? delivery
                ? ['you', 'Send the parcel']
                : null
            : delivery
              ? ['other', 'Paid. The shop delivers it next']
              : ['you', 'Collect it from the shop'];
    }

    return delivery
        ? tailor
            ? ['other', 'Waiting for the balance, then deliver it']
            : ['you', 'Pay the balance for delivery']
        : null;
}

export function waitingOn(
    order: Standing,
    role: Role,
): { who: Who; text: string } {
    const status = order.status as OrderStatus;
    const [who, text] = exception(order, role) ??
        (role === 'tailor' ? TAILOR : CUSTOMER)[status] ?? [
            'done',
            STATUS_LABEL[status] ?? order.status,
        ];

    return { who, text };
}

export const WHO_CLASS: Record<Who | 'late', string> = {
    you: 'bg-you-bg text-you',
    other: 'bg-shop-bg text-shop',
    done: 'bg-done-bg text-done',
    late: 'bg-late-bg text-late',
    off: 'bg-muted text-foreground',
};

const FINISHED: OrderStatus[] = ['completed', 'rejected', 'cancelled'];

export function isFinished(status: string): boolean {
    return FINISHED.includes(status as OrderStatus);
}

const DAY = 86_400_000;

function dayNumber(ymd: string): number {
    const [y, m, d] = ymd.slice(0, 10).split('-').map(Number);

    return Date.UTC(y, m - 1, d) / DAY;
}

/** Whole days from `today` to `due`, both plain Y-m-d days in the shop's calendar. Negative is late. */
export function daysUntil(due: string, today: string): number {
    return Math.round(dayNumber(due) - dayNumber(today));
}

export type Due = {
    days: number;
    label: string;
    tone: 'late' | 'soon' | 'ok';
};

/** How late or close an order is. Finished orders and orders without a date have no urgency. */
export function dueInfo(
    due: string | null | undefined,
    status: string,
    today: string,
): Due | null {
    if (!due || isFinished(status)) {
        return null;
    }

    const days = daysUntil(due, today);

    if (days < 0) {
        return {
            days,
            tone: 'late',
            label: days === -1 ? '1 day late' : `${-days} days late`,
        };
    }

    if (days === 0) {
        return { days, tone: 'late', label: 'Due today' };
    }

    return {
        days,
        tone: days <= 7 ? 'soon' : 'ok',
        label: days === 1 ? 'Due tomorrow' : `${days} days left`,
    };
}

/**
 * What the customer has to pay right now: the deposit once the shop accepts, the balance once it is ready, and
 * nothing while the shop still has to confirm what they sent.
 */
export function payNow(
    order: Standing & { deposit: number; paid: number; owed: number },
): number {
    if (order.paymentPending === 'shop') {
        return 0;
    }

    if (order.status === 'accepted') {
        return Math.max(0, order.deposit - order.paid);
    }

    return order.status === 'ready' ? order.owed : 0;
}

/** Who an order is waiting on, in words for a chip. */
export function waitingChip(status: OrderStatus, who: Who): string {
    return who === 'you'
        ? 'Waiting on you'
        : who === 'other'
          ? 'Waiting on the shop'
          : STATUS_LABEL[status];
}
