import { describe, expect, it } from 'vitest';
import { isImagePreview, orderPreviewSrc } from './order-label';

describe('isImagePreview', () => {
    it('knows a picture by its extension', () => {
        expect(isImagePreview('/storage/designs/a.png?v=1')).toBe(true);
    });

    it('knows the private preview address, which has no extension', () => {
        expect(isImagePreview('/orders/abc/files/preview')).toBe(true);
        expect(isImagePreview('/designs/abc/files/preview?v=cf305bf51d')).toBe(
            true,
        );
    });

    it('does not take a document for a picture', () => {
        expect(isImagePreview('/orders/abc/files/vector')).toBe(false);
        expect(isImagePreview('/designs/a.pdf')).toBe(false);
        expect(isImagePreview(null)).toBe(false);
    });
});

describe('orderPreviewSrc', () => {
    it('uses the stored preview when it is a picture', () => {
        expect(
            orderPreviewSrc({
                designPreview: '/orders/abc/files/preview',
                designVectorRaster: '/orders/abc/files/raster',
            }),
        ).toBe('/orders/abc/files/preview');
    });

    it('falls back to the vector raster when the preview is not a picture', () => {
        expect(
            orderPreviewSrc({
                designPreview: '/orders/abc/files/vector',
                designVectorRaster: '/orders/abc/files/raster',
            }),
        ).toBe('/orders/abc/files/raster');
    });

    it('returns nothing when the order has no picture', () => {
        expect(orderPreviewSrc({})).toBeNull();
        expect(
            orderPreviewSrc({ designPreview: '/orders/abc/files/vector' }),
        ).toBeNull();
    });
});
