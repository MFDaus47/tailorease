import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GarmentTemplate } from './garment-template';
import { HEX } from './part-colors';
import { buildLook, STUDIO_TEMPLATES } from './studio-templates';

const load = (name: string): GarmentTemplate =>
    JSON.parse(
        readFileSync(`public/templates/${name}.json`, 'utf8'),
    ) as GarmentTemplate;

describe('studio templates', () => {
    for (const garment of ['polo', 'mens_t_shirt', 'collarless_short']) {
        const template = load(garment);

        for (const spec of STUDIO_TEMPLATES) {
            it(`${spec.id} fits the ${garment} pattern`, () => {
                const look = buildLook(spec, template);

                expect(look.shirtColor).toMatch(HEX);
                expect(look.elements.length).toBeGreaterThan(0);
                expect(new Set(look.elements.map((e) => e.id)).size).toBe(
                    look.elements.length,
                );

                for (const element of look.elements) {
                    // A background covers whole pieces, so it has no box of its own.
                    if (element.type === 'background') {
                        expect(element.panels).toContain('front');
                        continue;
                    }

                    const panel = template.panels.find(
                        (item) => item.id === element.panel,
                    );

                    expect(
                        panel,
                        `${element.name} is on a real piece`,
                    ).toBeTruthy();
                    expect(element.x).toBeGreaterThanOrEqual(0);
                    expect(element.y).toBeGreaterThanOrEqual(0);
                    expect(element.x + element.width).toBeLessThanOrEqual(
                        (panel?.widthMm ?? 0) + 0.01,
                    );
                    expect(element.y + element.height).toBeLessThanOrEqual(
                        (panel?.heightMm ?? 0) + 0.01,
                    );
                }
            });
        }
    }
});
