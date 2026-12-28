import { describe, expect, it } from 'vitest';
import { formatRM } from './money';
import { orderCopy } from './order-copy';

const order = {
    id: 'abc',
    name: 'Polo kelab',
    product: 'Collared Polo',
    productId: 'p1',
    deposit: 175,
    paid: 0,
    owed: 350,
};

describe('orderCopy', () => {
    it('asks for the deposit once the shop accepts, with the amount', () => {
        const copy = orderCopy({ ...order, status: 'accepted' });

        expect(copy.headline).toBe('Your order is accepted.');
        expect(copy.action).toEqual({
            label: `Pay ${formatRM(175)} deposit`,
            href: '/orders/abc/checkout',
        });
    });

    it('asks for the balance once ready, and says how it gets to you', () => {
        const ready = { ...order, status: 'ready', owed: 175 };

        expect(orderCopy(ready).action?.label).toBe(
            `Pay ${formatRM(175)} balance`,
        );
        expect(orderCopy(ready).say).toContain('collect');
        expect(orderCopy({ ...ready, fulfilment: 'delivery' }).say).toContain(
            'delivers',
        );
    });

    it('sends a rejected order back to the editor and a finished one to a reorder', () => {
        expect(orderCopy({ ...order, status: 'rejected' }).action?.href).toBe(
            '/orders/abc/edit',
        );
        expect(
            orderCopy({
                ...order,
                status: 'in_production',
                changeRequest: 'awaiting_customer',
            }).headline,
        ).toContain('needs your answer');
        expect(orderCopy({ ...order, status: 'completed' }).action?.href).toBe(
            '/order-form?product=p1',
        );
    });

    it('passes on why the shop said no', () => {
        const rejected = { ...order, status: 'rejected' };

        expect(
            orderCopy({ ...rejected, rejectionReason: 'Out of navy fabric.' })
                .say,
        ).toBe(
            'The shop says: Out of navy fabric. Change the order and send it again.',
        );
        expect(orderCopy(rejected).say).toBe(
            'Change the order and send it again.',
        );
    });

    it('says the shop is checking once a payment is sent, and offers no second one', () => {
        for (const status of ['accepted', 'ready']) {
            const copy = orderCopy({
                ...order,
                status,
                paymentPending: 'shop',
            });

            expect(copy.say).toContain('checking your');
            expect(copy.action?.label).toBe('Open order');
        }
    });

    it('sends an unfinished online payment back to the checkout', () => {
        const copy = orderCopy({
            ...order,
            status: 'accepted',
            paymentPending: 'online',
        });

        expect(copy.action).toEqual({
            label: `Finish paying ${formatRM(175)}`,
            href: '/orders/abc/checkout',
        });
    });

    it('asks for no balance when the order is already paid', () => {
        const paid = { ...order, status: 'ready', paid: 350, owed: 0 };

        expect(orderCopy(paid).say).toBe(
            'It is paid in full. Collect it from the shop.',
        );
        expect(orderCopy({ ...paid, fulfilment: 'delivery' }).say).toBe(
            'It is paid in full. The shop delivers it next.',
        );
    });

    it('does not say a delivered order was collected', () => {
        const done = { ...order, status: 'completed' };

        expect(orderCopy(done).headline).toBe('You collected your order.');
        expect(orderCopy({ ...done, fulfilment: 'delivery' }).headline).toBe(
            'Your order was delivered.',
        );
    });
});
