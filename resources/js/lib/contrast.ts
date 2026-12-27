function luminance(hex: string): number | null {
    const clean = hex.replace('#', '');

    if (!/^[0-9a-f]{6}$/i.test(clean)) {
        return null;
    }

    const channel = (offset: number) => {
        const value = parseInt(clean.substring(offset, offset + 2), 16) / 255;

        return value <= 0.03928
            ? value / 12.92
            : ((value + 0.055) / 1.055) ** 2.4;
    };

    return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

/** How far apart two colours are to the eye, from 1 (the same) to 21. Null when one is not a full hex colour. */
export function contrast(a: string, b: string): number | null {
    const la = luminance(a);
    const lb = luminance(b);

    if (la === null || lb === null) {
        return null;
    }

    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Large lettering needs a contrast of 3 to be read. */
export function readsOn(ink: string, cloth: string): boolean {
    return (contrast(ink, cloth) ?? 1) >= 3;
}

/** White where it can be read, and near-black on the cloth where it cannot. */
export function inkOn(cloth: string): string {
    return readsOn('#ffffff', cloth) ? '#ffffff' : '#111111';
}
