import { fontStack } from '@/lib/designer-fonts';
import type { TextElement } from '@/types/designer';

/** A canvas `font` value for a text element at the given pixel size. */
export function canvasFontFor(
    element: Pick<TextElement, 'fontFamily' | 'fontStyle' | 'fontWeight'>,
    px: number,
): string {
    const style = element.fontStyle === 'italic' ? 'italic ' : '';
    const weight = element.fontWeight === 'bold' ? 700 : 400;

    return `${style}${weight} ${px}px ${fontStack(element.fontFamily)}`;
}

/** Konva's `fontStyle` string for the same element. */
export function konvaFontStyle(
    element: Pick<TextElement, 'fontStyle' | 'fontWeight'>,
): string {
    const parts = [
        element.fontStyle === 'italic' ? 'italic' : '',
        element.fontWeight === 'bold' ? 'bold' : '',
    ].filter(Boolean);

    return parts.length > 0 ? parts.join(' ') : 'normal';
}
