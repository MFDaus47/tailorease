/** The typefaces the designer offers. They are loaded by the Vite font plugin (see vite.config.ts). */
export const DESIGNER_FONTS = [
    'Inter',
    'Poppins',
    'Montserrat',
    'Oswald',
    'Playfair Display',
    'Bebas Neue',
    'Roboto',
    'Open Sans',
] as const;

/** A CSS font stack. Quotes keep names such as "Bebas Neue" valid on canvas and in SVG. */
export function fontStack(family: string | undefined): string {
    const name = (family || 'Inter').replace(/["']/g, '');

    return `"${name}", "Inter", Arial, sans-serif`;
}

const requested = new Map<string, Promise<void>>();

/**
 * Wait until the web fonts a design uses are ready. Canvas and SVG measure text with
 * whatever font is loaded at that moment, so a layout built too early wraps wrongly.
 * A font that cannot be fetched never blocks: it times out and the fallback is used.
 */
export function ensureFonts(
    families: Iterable<string>,
    timeoutMs = 2500,
): Promise<void> {
    if (typeof document === 'undefined' || !('fonts' in document)) {
        return Promise.resolve();
    }

    const jobs: Promise<void>[] = [];

    for (const family of new Set(families)) {
        for (const spec of [
            `400 32px ${fontStack(family)}`,
            `700 32px ${fontStack(family)}`,
            `italic 400 32px ${fontStack(family)}`,
            `italic 700 32px ${fontStack(family)}`,
        ]) {
            const key = spec;
            let job = requested.get(key);

            if (!job) {
                job = Promise.race([
                    document.fonts.load(spec).then(() => undefined),
                    new Promise<void>((resolve) =>
                        setTimeout(resolve, timeoutMs),
                    ),
                ]).catch(() => undefined);
                requested.set(key, job);
            }

            jobs.push(job);
        }
    }

    return Promise.all(jobs).then(() => undefined);
}

export function textFamilies(
    elements: Array<{ type: string; fontFamily?: string }>,
): string[] {
    return elements
        .filter((element) => element.type === 'text')
        .map((element) => element.fontFamily || 'Inter');
}
