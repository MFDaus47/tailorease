import { formatRM } from './money';
import { payNow } from './order-status';
import type { Standing } from './order-status';

/** What the copy needs to know about an order. */
export type CopyOrder = Standing & {
    id: string;
    name?: string | null;
    product: string;
    productId?: string | null;
    rejectionReason?: string | null;
    deposit: number;
    paid: number;
    owed: number;
};

export type Copy = {
    headline: string;
    say: string;
    action?: { label: string; href: string };
};

/**
 * One sentence about where the order stands, and the one thing to do next. The order's name is never the subject:
 * a name such as "Team jerseys" would make "Team jerseys is accepted". The page shows the name beside it.
 */
export function orderCopy(order: CopyOrder): Copy {
    const open = { label: 'Open order', href: `/order-tracking/${order.id}` };
    const pay = payNow(order);
    const checking = order.paymentPending === 'shop';
    const delivery = order.fulfilment === 'delivery';
    const payAction = (kind: string) =>
        pay > 0
            ? {
                  label:
                      order.paymentPending === 'online'
                          ? `Finish paying ${formatRM(pay)}`
                          : `Pay ${formatRM(pay)} ${kind}`,
                  href: `/orders/${order.id}/checkout`,
              }
            : open;

    // Nothing moves until the customer answers, so that comes before the status.
    if (order.changeRequest === 'awaiting_customer') {
        return {
            headline: 'Your order needs your answer.',
            say: 'The shop can make your change, with new terms. Accept or decline them.',
            action: open,
        };
    }

    switch (order.status) {
        case 'pending':
            return {
                headline: 'Your order is with the shop.',
                say: 'The shop is reviewing it. We tell you the moment they decide.',
                action: open,
            };
        case 'accepted':
            return {
                headline: 'Your order is accepted.',
                say: checking
                    ? 'The shop is checking your deposit, then it starts cutting.'
                    : 'Pay the deposit and the shop starts cutting.',
                action: payAction('deposit'),
            };
        case 'deposit_paid':
            return {
                headline: 'Your deposit is in.',
                say: 'The shop will start sewing soon.',
                action: open,
            };
        case 'in_production':
            return {
                headline: 'Your order is being sewn.',
                say: 'Next, the shop checks every piece.',
                action: open,
            };
        case 'quality_check':
            return {
                headline: 'Your order is being checked.',
                say: 'Almost there. We tell you when it is ready.',
                action: open,
            };
        case 'ready':
            return {
                headline: order.dispatchedAt
                    ? 'Your order is on its way.'
                    : 'Your order is ready.',
                say: order.dispatchedAt
                    ? checking
                        ? 'The shop has sent it and is checking your payment.'
                        : order.owed > 0
                          ? 'The shop has sent it. Pay the balance, then confirm here when it arrives.'
                          : 'The shop has sent it. Confirm here when it arrives.'
                    : checking
                      ? `The shop is checking your payment, then ${delivery ? 'it delivers your order' : 'you can collect it'}.`
                      : order.owed > 0
                        ? `Pay the balance and ${delivery ? 'the shop delivers it' : 'collect it from the shop'}.`
                        : `It is paid in full. ${delivery ? 'The shop delivers it next' : 'Collect it from the shop'}.`,
                action: payAction('balance'),
            };
        case 'completed':
            return {
                headline: delivery
                    ? 'Your order was delivered.'
                    : 'You collected your order.',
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
                headline: 'The shop could not take your order.',
                say: order.rejectionReason
                    ? `The shop says: ${order.rejectionReason.replace(/[.\s]+$/, '')}. Change the order and send it again.`
                    : 'Change the order and send it again.',
                action: {
                    label: 'Edit and send again',
                    href: `/orders/${order.id}/edit`,
                },
            };
        default:
            return {
                headline: 'Your order was cancelled.',
                say: 'Nothing more to do on this one.',
                action: { label: 'Make a new order', href: '/catalog' },
            };
    }
}
