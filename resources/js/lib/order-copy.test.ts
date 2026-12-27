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

        expect(copy.headline).toBe('Polo kelab is accepted.');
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
});
