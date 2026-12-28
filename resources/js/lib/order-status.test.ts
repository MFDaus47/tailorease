import { describe, expect, it } from 'vitest';
import {
    THREAD,
    daysUntil,
    dueInfo,
    madeFraction,
    payNow,
    threadIndex,
    threadStops,
    waitingOn,
} from './order-status';

describe('waitingOn', () => {
    it('tells each side what to do', () => {
        expect(waitingOn({ status: 'accepted' }, 'customer')).toEqual({
            who: 'you',
            text: 'Pay the deposit',
        });
        expect(waitingOn({ status: 'accepted' }, 'tailor').who).toBe('other');
        expect(waitingOn({ status: 'pending' }, 'tailor').who).toBe('you');
        expect(waitingOn({ status: 'completed' }, 'customer').who).toBe('done');
        // Not in the green of an order that went well.
        expect(waitingOn({ status: 'cancelled' }, 'tailor').who).toBe('off');
    });

    it('passes the turn to the shop once the customer has sent a payment', () => {
        const sent = { status: 'accepted', paymentPending: 'shop' } as const;

        expect(waitingOn(sent, 'customer').who).toBe('other');
        expect(waitingOn(sent, 'customer').text).toContain('confirm');
        expect(waitingOn(sent, 'tailor').who).toBe('you');
    });

    it('leaves an unfinished online payment with the customer', () => {
        const started = {
            status: 'ready',
            owed: 175,
            paymentPending: 'online',
        } as const;

        expect(waitingOn(started, 'customer')).toEqual({
            who: 'you',
            text: 'Finish your online payment',
        });
        expect(waitingOn(started, 'tailor').who).toBe('other');
    });

    it('does not ask for a balance that is already paid', () => {
        expect(waitingOn({ status: 'ready', owed: 175 }, 'customer').text).toBe(
            'Collect it and pay the balance',
        );
        expect(waitingOn({ status: 'ready', owed: 0 }, 'customer').text).toBe(
            'Collect it from the shop',
        );
    });

    it('never tells a customer to collect an order that is delivered', () => {
        const delivery = { fulfilment: 'delivery' };

        for (const status of ['ready', 'completed']) {
            for (const owed of [0, 175]) {
                for (const role of ['customer', 'tailor'] as const) {
                    expect(
                        waitingOn({ ...delivery, status, owed }, role).text,
                    ).not.toMatch(/collect/i);
                }
            }
        }

        expect(
            waitingOn({ ...delivery, status: 'ready', owed: 0 }, 'tailor').who,
        ).toBe('you');
    });

    it('waits for the parcel, not the shop, once it has been sent', () => {
        const sent = {
            status: 'ready',
            fulfilment: 'delivery',
            dispatchedAt: '28 Dec 2026',
        };

        expect(waitingOn({ ...sent, owed: 0 }, 'tailor').who).toBe('other');
        expect(waitingOn({ ...sent, owed: 0 }, 'customer').text).toBe(
            'On its way to you',
        );
        expect(waitingOn({ ...sent, owed: 175 }, 'customer').who).toBe('you');
    });

    it('puts an open change request before the status', () => {
        const order = { status: 'in_production', owed: 175 };

        expect(
            waitingOn({ ...order, changeRequest: 'pending' }, 'tailor').text,
        ).toBe('Answer the change request');
        expect(
            waitingOn({ ...order, changeRequest: 'pending' }, 'customer').who,
        ).toBe('other');
        expect(
            waitingOn(
                { ...order, changeRequest: 'awaiting_customer' },
                'customer',
            ).who,
        ).toBe('you');
        expect(
            waitingOn(
                { ...order, changeRequest: 'awaiting_customer' },
                'tailor',
            ).who,
        ).toBe('other');
    });
});

describe('dueInfo', () => {
    const today = '2026-12-05';

    it('counts whole days on the shop calendar', () => {
        expect(daysUntil('2026-12-12', today)).toBe(7);
        expect(daysUntil('2026-12-04', today)).toBe(-1);
    });

    it('marks late, today, soon and fine', () => {
        expect(dueInfo('2026-12-01', 'in_production', today)?.tone).toBe(
            'late',
        );
        expect(dueInfo('2026-12-05', 'pending', today)?.label).toBe(
            'Due today',
        );
        expect(dueInfo('2026-12-12', 'ready', today)?.tone).toBe('soon');
        expect(dueInfo('2026-12-13', 'ready', today)?.tone).toBe('ok');
    });

    it('has no urgency for finished orders or a missing date', () => {
        expect(dueInfo('2026-12-01', 'completed', today)).toBeNull();
        expect(dueInfo('2026-12-01', 'cancelled', today)).toBeNull();
        expect(dueInfo(null, 'pending', today)).toBeNull();
    });
});

describe('thread', () => {
    it('places each normal status on the seven stops', () => {
        expect(THREAD).toHaveLength(7);
        expect(threadIndex('pending')).toBe(0);
        expect(threadIndex('in_production')).toBe(3);
        expect(threadIndex('completed')).toBe(6);
    });

    it('has no place for rejected, cancelled or unknown orders', () => {
        expect(threadIndex('rejected')).toBe(-1);
        expect(threadIndex('cancelled')).toBe(-1);
        expect(threadIndex('nonsense')).toBe(-1);
    });

    it('ends with delivery for an order that is delivered', () => {
        expect(threadStops('pickup').at(-1)?.label).toBe('Collected');
        expect(threadStops('delivery').map((stop) => stop.status)).toEqual(
            THREAD.map((stop) => stop.status),
        );
        expect(threadStops('delivery').at(-2)?.label).toBe('Ready to deliver');
        expect(threadStops('delivery').at(-1)?.label).toBe('Delivered');
    });

    it('makes the garment grow stage by stage and never past finished', () => {
        const steps = THREAD.map((stop) => madeFraction(stop.status));
        expect(steps).toEqual([...steps].sort((a, b) => a - b));
        expect(steps[0]).toBe(0);
        expect(madeFraction('ready')).toBe(1);
        expect(madeFraction('rejected')).toBe(0);
    });
});

describe('payNow', () => {
    const order = { deposit: 175, paid: 0, owed: 350 };

    it('is the deposit once accepted, the balance once ready, and nothing else', () => {
        expect(payNow({ ...order, status: 'accepted' })).toBe(175);
        expect(payNow({ ...order, status: 'accepted', paid: 175 })).toBe(0);
        expect(payNow({ ...order, status: 'ready', owed: 175 })).toBe(175);
        expect(payNow({ ...order, status: 'in_production' })).toBe(0);
    });

    it('is nothing while the shop checks a payment, but an online one can still be finished', () => {
        const accepted = { ...order, status: 'accepted' };

        expect(payNow({ ...accepted, paymentPending: 'shop' })).toBe(0);
        expect(payNow({ ...accepted, paymentPending: 'online' })).toBe(175);
    });
});
