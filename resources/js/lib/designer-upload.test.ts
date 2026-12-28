import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DesignElement } from '@/types/designer';
import {
    coversPanel,
    pagesParam,
    panelArtElements,
    uploadedPages,
    wholePage,
} from './designer-upload';
import type { GarmentTemplate, PanelId } from './garment-template';
import { buildElementLayoutSvg } from './production-export';

const load = (name: string): GarmentTemplate =>
    JSON.parse(
        readFileSync(`public/templates/${name}.json`, 'utf8'),
    ) as GarmentTemplate;

const pieces: PanelId[] = ['front', 'back', 'sleeve_left', 'sleeve_right'];

describe('panelArtElements', () => {
    it.each(['polo', 'vneck_jersey', 'muslimah_long'])(
        'lays every piece over its own %s panel and its bleed',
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
                    panel.widthMm + 20,
                    panel.heightMm + 20,
                ]);
                expect([element.x, element.y]).toEqual([-10, -10]);
                expect(coversPanel(element, panel)).toBe(true);
            }
        },
    );

    it('keeps where the piece came from, so the shop can print the page itself', () => {
        const template = load('polo');
        const origin = wholePage(1);
        const [traced, plain] = panelArtElements(
            [
                { panel: 'front', src: '/a', origin },
                { panel: 'back', src: '/b' },
            ],
            template,
        );

        expect(traced.origin).toEqual(origin);
        expect(plain).not.toHaveProperty('origin');
    });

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

describe('the print layout', () => {
    const layout = (element: DesignElement) =>
        buildElementLayoutSvg(load('polo'), [element], '#ffffff');
    const [front] = panelArtElements(
        [
            {
                panel: 'front',
                src: 'data:image/png;base64,AAAA',
                origin: {
                    page: 1,
                    place: [-0.25, 0, 2.5, 1.5],
                    mirror: true,
                    clip: [
                        [0, 0],
                        [1, 0.5],
                        [0, 1],
                    ],
                },
            },
        ],
        load('polo'),
    );

    it('says which page to print instead of the picture', () => {
        expect(layout(front)).toContain(
            'data-original="1 -0.250000 0.000000 2.500000 1.500000 1" data-original-clip="0.000000,0.000000 1.000000,0.500000 0.000000,1.000000"',
        );
    });

    it('says nothing about a picture the customer added', () => {
        expect(layout({ ...front, origin: undefined })).not.toContain(
            'data-original',
        );
    });
});
