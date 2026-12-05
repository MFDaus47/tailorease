/**
 * Ringgit on the screen. The server prices every order in whole sen; these helpers show
 * amounts the same way everywhere and give the order form an estimate that matches it.
 */

const ringgit = new Intl.NumberFormat('en-MY', {
    style: 'currency',
    currency: 'MYR',
});

/** "RM 97.50": always two decimals, thousands grouped. Missing or broken values show as RM 0.00. */
export function formatRM(amount: number | string | null | undefined): string {
    const value = Number(amount);

    return ringgit.format(Number.isFinite(value) ? value : 0);
}

/** Ringgit to whole sen, without float drift (1.005 * 100 is 100.49999999999999). */
export function toSen(amount: number | string): number {
    return Math.round(Math.round(Number(amount) * 100 * 1e4) / 1e4);
}

export type EstimateLine = {
    unitPrice: number;
    quantity: number;
    depositRate: number;
    /** The line's price in sen when its sizes cost different amounts. Otherwise quantity × unitPrice. */
    subtotalSen?: number;
};

/**
 * What the server will charge, worked out the same way: each line in sen, the deposit as
 * the sum of every line's own rate, rounded once to a whole sen. Shown as an estimate;
 * the server's figure is the one that counts.
 */
export function estimateOrder(lines: EstimateLine[]): {
    total: number;
    deposit: number;
    remaining: number;
} {
    let totalSen = 0;
    let depositShare = 0;

    for (const line of lines) {
        const subtotal =
            line.subtotalSen ?? line.quantity * toSen(line.unitPrice);
        totalSen += subtotal;
        depositShare += subtotal * line.depositRate;
    }

    const depositSen = Math.round(Math.round(depositShare * 1e4) / 1e4);

    return {
        total: totalSen / 100,
        deposit: depositSen / 100,
        remaining: (totalSen - depositSen) / 100,
    };
}
