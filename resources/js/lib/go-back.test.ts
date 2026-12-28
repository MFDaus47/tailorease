import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { goBack, stepsBack } from './go-back';

const { visit, reload, on } = vi.hoisted(() => ({
    visit: vi.fn(),
    reload: vi.fn(),
    on: vi.fn(),
}));
vi.mock('@inertiajs/react', () => ({ router: { visit, reload, on } }));

const tab = (...paths: string[]) =>
    paths.map((path) => ({ url: `https://shop.test${path}` }));
const last = (paths: string[], signedIn = true) =>
    stepsBack(tab(...paths), paths.length - 1, signedIn);

test('goes to the page before', () => {
    expect(last(['/catalog', '/cuts/1'])).toBe(1);
    expect(last(['/kanban', '/order-tracking/1'])).toBe(1);
});

test('has nowhere to go when the page was opened from a link or a QR code', () => {
    expect(last(['/cuts/1'])).toBe(0);
});

test('ignores pages ahead of this one', () => {
    expect(stepsBack(tab('/cuts/1', '/help/size-guide'), 0, true)).toBe(0);
});

test('skips a form that was sent, and other visits to the same page', () => {
    expect(
        last([
            '/my-orders',
            '/order-tracking/1',
            '/orders/1/checkout',
            '/orders/1/payment-success',
            '/order-tracking/1?paid=1',
        ]),
    ).toBe(4);
    expect(last(['/catalog', '/order-form', '/order-tracking/1'])).toBe(2);
    expect(last(['/catalog', '/order-form', '/designer', '/order-form'])).toBe(
        3,
    );
    expect(last(['/login', '/dashboard'])).toBe(0);
});

test('does not mistake the users page for a sign-in step', () => {
    expect(last(['/users', '/order-tracking/1'])).toBe(1);
});

test('takes a visitor only to pages that are open to everyone', () => {
    expect(last(['/cuts/1', '/dashboard', '/login'], false)).toBe(2);
    expect(last(['/dashboard', '/login'], false)).toBe(0);
    expect(last(['/', '/register'], false)).toBe(1);
});

test('skips a page whose address the browser keeps to itself', () => {
    expect(
        stepsBack(
            [...tab('/catalog'), { url: null }, ...tab('/cuts/1')],
            2,
            true,
        ),
    ).toBe(2);
});

const go = vi.fn();

beforeEach(() => {
    vi.clearAllMocks();
});

afterEach(() => {
    vi.unstubAllGlobals();
});

test('opens the page above when the browser cannot say where the person came from', () => {
    vi.stubGlobal('window', { history: { go } });
    goBack('/catalog');

    expect(visit).toHaveBeenCalledWith('/catalog');
    expect(go).not.toHaveBeenCalled();
});

test('goes back in history and then fetches that page again, once', () => {
    const stop = vi.fn();
    on.mockReturnValue(stop);
    vi.stubGlobal('window', {
        history: { go },
        navigation: {
            currentEntry: { index: 1 },
            entries: () => tab('/kanban', '/order-tracking/1'),
        },
    });
    goBack('/all-orders');

    expect(go).toHaveBeenCalledWith(-1);
    expect(visit).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();

    on.mock.calls[0][1]();
    expect(stop).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledOnce();
});
