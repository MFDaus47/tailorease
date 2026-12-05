/**
 * Bulk order sizes and their quantities.
 *
 * Orders are posted as multipart form data, so quantities saved earlier can come back as
 * strings ("4"). Added up as strings they join ("0" + "4" = "04"), which turned 4 shirts
 * into 4,000. Every sum and every hydration goes through this file.
 */

/** A size a product is sold in. The surcharge is ringgit added to the base price for each piece of that size. */
export type ProductSize = {
    code: string;
    surcharge: number;
    chest: string | null;
};

export type BulkSize = string;
export type SizeQuantities = Record<string, number>;

/** The sizes of a product that has not set its own. The server sends the real list. */
export const BULK_SIZES: BulkSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
export const MAX_PER_SIZE = 1000;

export const emptyQtys = (
    codes: readonly string[] = BULK_SIZES,
): SizeQuantities => Object.fromEntries(codes.map((code) => [code, 0]));

/** The codes to list for a product, in its own order. */
export const sizeCodes = (sizes?: ProductSize[]): string[] =>
    sizes && sizes.length > 0 ? sizes.map((size) => size.code) : BULK_SIZES;

const wholeQuantity = (value: unknown): number => {
    const quantity = Math.floor(Number(value));

    return Number.isFinite(quantity) && quantity > 0
        ? Math.min(MAX_PER_SIZE, quantity)
        : 0;
};

/** The given sizes only (a product's own, by default XS to XXL), each a whole number from 0 to MAX_PER_SIZE. Anything else counts as 0. */
export function normalizeSizes(
    saved: unknown,
    codes: readonly string[] = BULK_SIZES,
): SizeQuantities {
    const source = (saved && typeof saved === 'object' ? saved : {}) as Record<
        string,
        unknown
    >;

    return Object.fromEntries(
        codes.map((code) => [code, wholeQuantity(source[code])]),
    );
}

/** Total pieces across all sizes, however the quantities were stored. */
export function sumSizes(sizes: unknown): number {
    const source = (sizes && typeof sizes === 'object' ? sizes : {}) as Record<
        string,
        unknown
    >;

    return Object.values(source).reduce<number>(
        (total, value) => total + wholeQuantity(value),
        0,
    );
}

/** What one piece of this size costs in ringgit: the base price plus the size's surcharge. */
export function unitPriceFor(
    basePrice: number,
    sizes: ProductSize[] | undefined,
    code: string,
): number {
    const surcharge = sizes?.find((size) => size.code === code)?.surcharge ?? 0;

    return Math.round((basePrice + surcharge) * 100) / 100;
}

/** The price in sen of a product's quantities, size by size. */
export function subtotalSen(
    basePrice: number,
    sizes: ProductSize[] | undefined,
    quantities: SizeQuantities,
): number {
    return Object.entries(quantities).reduce(
        (total, [code, quantity]) =>
            total +
            wholeQuantity(quantity) *
                Math.round(unitPriceFor(basePrice, sizes, code) * 100),
        0,
    );
}
