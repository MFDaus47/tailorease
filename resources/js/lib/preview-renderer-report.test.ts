import { afterEach, expect, it, vi } from 'vitest';
import { reportPreviewRenderer } from './preview-renderer-report';

afterEach(() => vi.unstubAllEnvs());

it('collects nothing in a production build', () => {
    vi.stubEnv('DEV', false);

    const gl = new Proxy(
        {},
        {
            get: () => {
                throw new Error('touched the renderer');
            },
        },
    );

    expect(
        reportPreviewRenderer(gl as never, {} as never, 'studio-3d'),
    ).toBeNull();
});
