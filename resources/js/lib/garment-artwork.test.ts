import { beforeEach, expect, it, vi } from 'vitest';
import { textureFor } from './garment-artwork';
import type * as Template from './garment-template';
import type * as Sheet from './print-sheet';
import { composeSheetPreview } from './print-sheet';

vi.mock('./print-sheet', async (original) => ({
    ...(await original<typeof Sheet>()),
    composeSheetPreview: vi.fn(),
}));
vi.mock('./garment-template', async (original) => ({
    ...(await original<typeof Template>()),
    loadGarmentTemplate: vi.fn().mockResolvedValue(null),
}));

const compose = vi.mocked(composeSheetPreview);

beforeEach(() => {
    compose.mockReset();
});

it('lays the pieces of an uploaded print file out for the shirt', async () => {
    compose.mockResolvedValue('atlas');

    await expect(textureFor({ sheet: false }, 'upload.png')).resolves.toEqual({
        url: 'atlas',
        sheet: true,
    });
});

it('leaves a studio design alone, because its picture is already laid out', async () => {
    await expect(textureFor({ sheet: true }, 'studio.png')).resolves.toEqual({
        url: 'studio.png',
        sheet: true,
    });
    expect(compose).not.toHaveBeenCalled();
});

it('keeps a single picture as it is, also when it cannot be read', async () => {
    const asItIs = { url: 'logo.png', sheet: false };

    compose.mockResolvedValue(null);
    await expect(textureFor({}, 'logo.png')).resolves.toEqual(asItIs);

    compose.mockRejectedValue(new Error('unreadable'));
    await expect(textureFor({}, 'logo.png')).resolves.toEqual(asItIs);
});
