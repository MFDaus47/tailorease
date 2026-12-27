import { formatRM } from './money';
import { orderTitle } from './order-label';
import { payNow } from './order-status';

/** What the copy needs to know about an order. */
export type CopyOrder = {
    id: string;
    name?: string | null;
    product: string;
    productId?: string | null;
    status: string;
    deposit: number;
    paid: number;
    owed: number;
    fulfilment?: string;
    dispatchedAt?: string | null;
    changeRequest?: 'pending' | 'awaiting_customer' | null;
};

export type Copy = {
    headline: string;
    say: string;
    action?: { label: string; href: string };
};

/** One sentence about where the order stands, and the one thing to do next. */
export function orderCopy(order: CopyOrder): Copy {
    const title = orderTitle(order);
    const open = { label: 'Open order', href: `/order-tracking/${order.id}` };
    const pay = payNow(order);

    // Nothing moves until the customer answers, so that comes before the status.
    if (order.changeRequest === 'awaiting_customer') {
        return {
            headline: `${title} needs your answer.`,
            say: 'The shop can make your change, with new terms. Accept or decline them.',
            action: open,
        };
    }

    switch (order.status) {
        case 'pending':
            return {
                headline: `${title} is with the shop.`,
                say: 'The shop is reviewing it. We tell you the moment they decide.',
                action: open,
            };
        case 'accepted':
            return {
                headline: `${title} is accepted.`,
                say: 'Pay the deposit and the shop starts cutting.',
                action:
                    pay > 0
                        ? {
                              label: `Pay ${formatRM(pay)} deposit`,
                              href: `/orders/${order.id}/checkout`,
                          }
                        : open,
            };
        case 'deposit_paid':
            return {
                headline: `Deposit received for ${title}.`,
                say: 'The shop will start sewing soon.',
                action: open,
            };
        case 'in_production':
            return {
                headline: `${title} is being sewn.`,
                say: 'Next, the shop checks every piece.',
                action: open,
            };
        case 'quality_check':
            return {
                headline: `${title} is being checked.`,
                say: 'Almost there. We tell you when it is ready.',
                action: open,
            };
        case 'ready':
            return {
                headline: order.dispatchedAt
                    ? `${title} is on its way.`
                    : `${title} is ready.`,
                say: order.dispatchedAt
                    ? 'The shop has sent it. Confirm here when it arrives.'
                    : order.fulfilment === 'delivery'
                      ? 'Pay the balance and the shop delivers it.'
                      : 'Pay the balance and collect it from the shop.',
                action:
                    pay > 0
                        ? {
                              label: `Pay ${formatRM(pay)} balance`,
                              href: `/orders/${order.id}/checkout`,
                          }
                        : open,
            };
        case 'completed':
            return {
                headline: `You collected ${title}.`,
                say: 'Need more? Order it again, or make something new.',
                action: order.productId
                    ? {
                          label: 'Order it again',
                          href: `/order-form?product=${order.productId}`,
                      }
                    : { label: 'Browse the catalog', href: '/catalog' },
            };
        case 'rejected':
            return {
                headline: `The shop could not take ${title}.`,
                say: 'See why, change the order and send it again.',
                action: {
                    label: 'Edit and send again',
                    href: `/orders/${order.id}/edit`,
                },
            };
        default:
            return {
                headline: `${title} was cancelled.`,
                say: 'Nothing more to do on this one.',
                action: { label: 'Make a new order', href: '/catalog' },
            };
    }
}
