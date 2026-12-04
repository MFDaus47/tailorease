/**
 * Bulk order sizes and their quantities.
 *
 * Orders are posted as multipart form data, so quantities saved earlier can come back as
 * strings ("4"). Added up as strings they join ("0" + "4" = "04"), which turned 4 shirts
 * into 4,000. Every sum and every hydration goes through this file.
 */

export type BulkSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';
export type SizeQuantities = Record<BulkSize, number>;

export const BULK_SIZES: BulkSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
export const MAX_PER_SIZE = 1000;

export const emptyQtys = (): SizeQuantities => ({
    XS: 0,
    S: 0,
    M: 0,
    L: 0,
    XL: 0,
    XXL: 0,
});

/** Known sizes only, each a whole number from 0 to MAX_PER_SIZE. Anything else counts as 0. */
export function normalizeSizes(saved: unknown): SizeQuantities {
    const source = (saved && typeof saved === 'object' ? saved : {}) as Record<
        string,
        unknown
    >;
    const sizes = emptyQtys();

    for (const size of BULK_SIZES) {
        const value = Math.floor(Number(source[size]));
        sizes[size] =
            Number.isFinite(value) && value > 0
                ? Math.min(MAX_PER_SIZE, value)
                : 0;
    }

    return sizes;
}

/** Total pieces across all sizes, however the quantities were stored. */
export function sumSizes(sizes: unknown): number {
    const clean = normalizeSizes(sizes);

    return BULK_SIZES.reduce((total, size) => total + clean[size], 0);
}
