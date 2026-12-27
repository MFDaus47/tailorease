import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
    coversPanel,
    pagesParam,
    panelArtElements,
    uploadedPages,
} from './designer-upload';
import type { GarmentTemplate, PanelId } from './garment-template';

const load = (name: string): GarmentTemplate =>
    JSON.parse(
        readFileSync(`public/templates/${name}.json`, 'utf8'),
    ) as GarmentTemplate;

const pieces: PanelId[] = ['front', 'back', 'sleeve_left', 'sleeve_right'];

describe('panelArtElements', () => {
    it.each(['polo', 'vneck_jersey', 'muslimah_long'])(
        'lays every piece over its own %s panel, at the size of that panel',
        (garment) => {
            const template = load(garment);
            const elements = panelArtElements(
                pieces.map((panel) => ({ panel, src: `/${panel}.jpg` })),
                template,
            );

            expect(elements.map((element) => element.panel)).toEqual(pieces);

            for (const element of elements) {
                const panel = template.panels.find(
                    (item) => item.id === element.panel,
                )!;

                expect(element.src).toBe(`/${panel.id}.jpg`);
                expect([element.width, element.height]).toEqual([
                    panel.widthMm,
                    panel.heightMm,
                ]);
                expect(coversPanel(element, panel)).toBe(true);
            }
        },
    );

    it('skips a piece the garment does not have', () => {
        const template = load('mens_t_shirt');
        template.panels = template.panels.filter(
            (panel) => panel.id !== 'sleeve_right',
        );

        expect(
            panelArtElements([{ panel: 'sleeve_right', src: '/a' }], template),
        ).toEqual([]);
    });
});

describe('coversPanel', () => {
    it('is false for a logo and for art that has been turned', () => {
        const template = load('polo');
        const front = template.panels.find((panel) => panel.id === 'front')!;
        const [whole] = panelArtElements(
            [{ panel: 'front', src: '/a' }],
            template,
        );

        expect(coversPanel({ ...whole, width: 90 }, front)).toBe(false);
        expect(coversPanel({ ...whole, rotation: 10 }, front)).toBe(false);
    });
});

describe('uploadedPages', () => {
    const read = (...pages: string[]) =>
        uploadedPages(new URLSearchParams({ raster: pagesParam(pages) }));

    it('keeps every page of the file in order, from a new upload or a saved order', () => {
        const pages = [
            '/designs/previews/one.png',
            '/designs/previews/two.png',
            '/orders/6b30a4/files/raster?v=1',
        ];

        expect(read(...pages)).toEqual(pages);
    });

    it('refuses pictures from anywhere else', () => {
        expect(
            read(
                'https://example.com/storage/a.png',
                '//example.com/a.png',
                '/orders/6b30a4/files/vector',
            ),
        ).toEqual([]);
        expect(uploadedPages(new URLSearchParams())).toEqual([]);
    });
});
