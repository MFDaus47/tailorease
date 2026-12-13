import { describe, expect, it } from 'vitest';
import { isImagePreview } from './order-label';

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
