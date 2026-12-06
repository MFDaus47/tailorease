import { describe, expect, it } from 'vitest';
import {
    THREAD,
    daysUntil,
    dueInfo,
    madeFraction,
    payNow,
    threadIndex,
    waitingOn,
} from './order-status';

describe('waitingOn', () => {
    it('tells each side what to do', () => {
        expect(waitingOn('accepted', 'customer')).toEqual({
            who: 'you',
            text: 'Pay the deposit',
        });
        expect(waitingOn('accepted', 'tailor').who).toBe('other');
        expect(waitingOn('pending', 'tailor').who).toBe('you');
        expect(waitingOn('completed', 'customer').who).toBe('done');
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
});
