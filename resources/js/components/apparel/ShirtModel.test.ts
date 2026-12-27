import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import {
    DEFAULT_PRINT_FIT,
    intoTile,
    printableWorldBounds,
    projectSheetUvs,
} from '@/components/apparel/ShirtModel';

/** A flat, front-facing piece of cloth. Sizes are close to vneck_jersey.glb, in metres. */
function piece(
    name: string,
    width: number,
    height: number,
    x: number,
    y: number,
): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height));
    mesh.name = name;
    mesh.position.set(x, y, 0);
    mesh.updateMatrixWorld(true);

    return mesh;
}

/** The smallest and largest texture position a mesh reads. */
function uvBox(mesh: THREE.Mesh) {
    const uv = mesh.geometry.getAttribute('uv');
    const u = Array.from({ length: uv.count }, (_, i) => uv.getX(i));
    const v = Array.from({ length: uv.count }, (_, i) => uv.getY(i));

    return {
        width: Math.max(...u) - Math.min(...u),
        height: Math.max(...v) - Math.min(...v),
        top: Math.max(...v),
    };
}

describe('sleeve print past the edge of the piece', () => {
    it('stretches the edge of plain art and mirrors a pattern', () => {
        expect(intoTile(1.1, false)).toBe(1);
        expect(intoTile(1.1, true)).toBeCloseTo(0.9);
        expect(intoTile(-0.1, false)).toBe(0);
        expect(intoTile(-0.1, true)).toBeCloseTo(0.1);
        expect(intoTile(0.4, true)).toBe(0.4);
    });
});

describe('projectSheetUvs', () => {
    it('gives a small body piece only its own part of the front print, not a shrunken copy of all of it', () => {
        const body = piece('Body', 0.36, 0.7, 0, 1.295);
        const insert = piece('Neck_Insert', 0.108, 0.07, 0, 1.505);
        const sleeves = piece('FABRIC_2', 0.56, 0.2, 0, 1.45);
        const meshes = [body, insert, sleeves];
        const bounds = printableWorldBounds(meshes);

        for (const mesh of meshes) {
            projectSheetUvs(mesh, meshes, bounds, DEFAULT_PRINT_FIT, true);
        }

        const whole = uvBox(body);
        const part = uvBox(insert);

        expect(part.width / whole.width).toBeCloseTo(0.108 / 0.36, 2);
        expect(part.height / whole.height).toBeCloseTo(0.07 / 0.7, 2);
        // It sits 105 mm below the top of the body, so it must not read the top of the print.
        expect(part.top).toBeLessThan(whole.top);
    });
});
