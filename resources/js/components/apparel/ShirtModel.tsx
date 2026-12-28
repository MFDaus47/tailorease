import { Center, useGLTF } from '@react-three/drei';
import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

import { bodyGirth } from '@/lib/body-girth';
import { hasPatternedSleeves, sleeveAspect } from '@/lib/print-sheet';

/** Fallback garment used when a product has no model_path of its own. */
export const DEFAULT_MODEL_PATH = '/models/mens_t_shirt.glb';

export type PrintLayout = 'full' | 'sheet';

export type PixelRect = { x: number; y: number; width: number; height: number };

export type PrintFit = {
    crop: boolean;
    scaleX: number;
    scaleY: number;
    offsetX: number;
    offsetY: number;
};

export const DEFAULT_PRINT_FIT: PrintFit = {
    crop: true,
    scaleX: 1,
    scaleY: 1,
    offsetX: 0,
    offsetY: 0,
};

type SheetImage = CanvasImageSource & { width: number; height: number };

const EMPTY_TEXTURE =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Xc5kAAAAASUVORK5CYII=';

export const ATLAS_SIZE = 1024;

/** Collar, placket, buttons, and renamed inner shells stay a solid trim color. */
const TRIM_MESH = /collar|placket|button|lining/i;

/** Blender helper grids. They are not part of the garment. */
const HELPER_MESH = /^plane(?:\b|[._\d])/i;

interface Props {
    color: string;
    rotation: number;
    designUrl: string | null;
    /** Per-product GLB, e.g. product.modelPath. Falls back to DEFAULT_MODEL_PATH. */
    modelPath?: string | null;
    /** Solid color for collar, placket, and buttons. Defaults to white. */
    trimColor?: string;
    /**
     * `sheet` is a front-left / back-right / sleeves-below atlas, from an upload or the designer.
     * `full` uses the image as-is on the model's own UVs.
     */
    layout?: PrintLayout;
    /** Live sheet fit. Omitted values match the order form: crop on, scale 1, no offset. */
    fit?: PrintFit;
    /** Flat collar panel. Applied to a mesh whose name contains "collar". */
    collarUrl?: string | null;
    /** Best-effort sleeve color when the print has no separate sleeve piece. */
    sleeveTint?: { left: string; right: string } | null;
    /** The flat sleeve pieces of a print sheet go on the arms instead of the body panels. */
    mapSleeves?: boolean;
    /** Carry a pattern on round the back of the arm instead of stretching its edge. */
    repeatSleeves?: boolean;
    /** When true, the print lab paints the garment by part instead of using the uploaded picture. */
    regionPreview?: boolean;
}

function isMesh(object: THREE.Object3D): object is THREE.Mesh {
    return (object as THREE.Mesh).isMesh === true;
}

function isTrimMesh(name: string): boolean {
    return TRIM_MESH.test(name);
}

function isCollarMesh(name: string): boolean {
    return /collar/i.test(name);
}

function isHardTrim(name: string): boolean {
    return /placket|button|lining/i.test(name);
}

const REGION_SHIRT = new THREE.Color('#ffffff');
const REGION_FRONT = new THREE.Color('#ff4d00');
const REGION_BACK = new THREE.Color('#1a56ff');
const REGION_COLLAR = new THREE.Color('#00a86b');
const REGION_NECK = new THREE.Color('#e10600');
const REGION_BUTTON = new THREE.Color('#111111');
const REGION_SLEEVE_LEFT = new THREE.Color('#f5c400');
const REGION_SLEEVE_RIGHT = new THREE.Color('#7c3aed');

function regionRole(name: string): 'collar' | 'neck' | 'button' | 'body' {
    if (/collar/i.test(name)) {
        return 'collar';
    }

    if (/placket|neck|rib|strip|binding|tape/i.test(name)) {
        return 'neck';
    }

    if (/button/i.test(name)) {
        return 'button';
    }

    return 'body';
}

function writeColor(colors: Float32Array, index: number, color: THREE.Color) {
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
}

/** Only the separate sleeve shell is a sleeve. The body stops at the armhole and stays a body panel. */
function pointIsSleeve(meshName: string): boolean {
    return /fabric[\s_]*2/i.test(meshName);
}

/** Solid part colors so the print lab can tell the shirt, front, back, collar, neck, and sleeve apart. */
function paintRegionPreview(mesh: THREE.Mesh, bounds: WorldBounds | null) {
    const position = mesh.geometry.getAttribute('position');
    const sourceNormal = mesh.geometry.getAttribute('normal');
    const colors = new Float32Array(position.count * 3);
    const role = regionRole(mesh.name);
    const solid =
        role === 'collar'
            ? REGION_COLLAR
            : role === 'neck'
              ? REGION_NECK
              : role === 'button'
                ? REGION_BUTTON
                : null;
    const world = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);

    for (let index = 0; index < position.count; index += 1) {
        if (solid) {
            writeColor(colors, index, solid);
            continue;
        }

        world
            .fromBufferAttribute(position as THREE.BufferAttribute, index)
            .applyMatrix4(mesh.matrixWorld);

        if (pointIsSleeve(mesh.name)) {
            const center = bounds ? (bounds.minX + bounds.maxX) / 2 : 0;
            writeColor(
                colors,
                index,
                world.x < center ? REGION_SLEEVE_LEFT : REGION_SLEEVE_RIGHT,
            );
            continue;
        }

        if (sourceNormal) {
            normal.set(
                sourceNormal.getX(index),
                sourceNormal.getY(index),
                sourceNormal.getZ(index),
            );
        } else {
            normal.set(0, 0, 1);
        }

        normal.applyMatrix3(normalMatrix).normalize();
        const color =
            Math.abs(normal.z) < 0.35
                ? REGION_SHIRT
                : normal.z > 0
                  ? REGION_FRONT
                  : REGION_BACK;
        writeColor(colors, index, color);
    }

    const geometry = mesh.geometry.clone();
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    mesh.geometry = geometry;
    mesh.userData.projectedGeometry = true;
}

function cloneMaterials(
    material: THREE.Material | THREE.Material[],
): THREE.Material | THREE.Material[] {
    if (Array.isArray(material)) {
        return material.map((entry) => entry.clone());
    }

    return material.clone();
}

function eachMaterial(
    material: THREE.Material | THREE.Material[],
    visit: (entry: THREE.MeshStandardMaterial) => void,
) {
    const list = Array.isArray(material) ? material : [material];

    for (const entry of list) {
        visit(entry as THREE.MeshStandardMaterial);
    }
}

/**
 * Left half of a front/back sheet fills u 0–0.5, right half fills u 0.5–1.
 * Neck of each drawing stays at the top of the image so it maps to v = 1 when flipY is set.
 */

/** Bounds of pixels that are not empty margin, so a flat mockup fills the shirt instead of its white border. */
function contentRect(
    image: SheetImage,
    sourceX: number,
    sourceY: number,
    sourceWidth: number,
    sourceHeight: number,
): PixelRect {
    const sampleWidth = Math.max(1, Math.min(sourceWidth, 256));
    const sampleHeight = Math.max(
        1,
        Math.round(sampleWidth * (sourceHeight / sourceWidth)),
    );
    const sample = document.createElement('canvas');
    sample.width = sampleWidth;
    sample.height = sampleHeight;
    const sampleContext = sample.getContext('2d', { willReadFrequently: true });

    if (!sampleContext) {
        return {
            x: sourceX,
            y: sourceY,
            width: sourceWidth,
            height: sourceHeight,
        };
    }

    sampleContext.drawImage(
        image,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        0,
        0,
        sampleWidth,
        sampleHeight,
    );

    let pixels: Uint8ClampedArray;

    try {
        pixels = sampleContext.getImageData(
            0,
            0,
            sampleWidth,
            sampleHeight,
        ).data;
    } catch {
        return {
            x: sourceX,
            y: sourceY,
            width: sourceWidth,
            height: sourceHeight,
        };
    }

    let minX = sampleWidth;
    let minY = sampleHeight;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < sampleHeight; y += 1) {
        for (let x = 0; x < sampleWidth; x += 1) {
            const offset = (y * sampleWidth + x) * 4;
            const alpha = pixels[offset + 3];
            const red = pixels[offset];
            const green = pixels[offset + 1];
            const blue = pixels[offset + 2];

            if (alpha < 16 || (red > 245 && green > 245 && blue > 245)) {
                continue;
            }

            if (x < minX) {
                minX = x;
            }

            if (y < minY) {
                minY = y;
            }

            if (x > maxX) {
                maxX = x;
            }

            if (y > maxY) {
                maxY = y;
            }
        }
    }

    if (maxX < minX || maxY < minY) {
        return {
            x: sourceX,
            y: sourceY,
            width: sourceWidth,
            height: sourceHeight,
        };
    }

    const scaleX = sourceWidth / sampleWidth;
    const scaleY = sourceHeight / sampleHeight;

    return {
        x: sourceX + minX * scaleX,
        y: sourceY + minY * scaleY,
        width: Math.max(1, (maxX - minX + 1) * scaleX),
        height: Math.max(1, (maxY - minY + 1) * scaleY),
    };
}

/** Rectangles actually stretched onto the shirt. Crop off uses each full half. */
export function measureSheet(
    image: SheetImage,
    crop: boolean,
): { left: PixelRect; right: PixelRect } {
    const halfWidth = image.width / 2;
    const left = { x: 0, y: 0, width: halfWidth, height: image.height };
    const right = {
        x: halfWidth,
        y: 0,
        width: image.width - halfWidth,
        height: image.height,
    };

    if (!crop) {
        return { left, right };
    }

    return {
        left: contentRect(image, left.x, left.y, left.width, left.height),
        right: contentRect(image, right.x, right.y, right.width, right.height),
    };
}

/** The bitmap the sheet layout samples. The print lab shows this same canvas. */
export function renderSheetAtlas(
    image: SheetImage,
    crop: boolean,
): HTMLCanvasElement | null {
    const canvas = document.createElement('canvas');
    canvas.width = ATLAS_SIZE;
    canvas.height = ATLAS_SIZE;
    const context = canvas.getContext('2d');

    if (!context || image.width < 2 || image.height < 2) {
        return null;
    }

    const { left, right } = measureSheet(image, crop);
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
    context.drawImage(
        image,
        left.x,
        left.y,
        left.width,
        left.height,
        0,
        0,
        ATLAS_SIZE / 2,
        ATLAS_SIZE,
    );
    context.drawImage(
        image,
        right.x,
        right.y,
        right.width,
        right.height,
        ATLAS_SIZE / 2,
        0,
        ATLAS_SIZE / 2,
        ATLAS_SIZE,
    );

    return canvas;
}

function buildSheetAtlas(
    image: SheetImage,
    crop: boolean,
): THREE.CanvasTexture | null {
    const canvas = renderSheetAtlas(image, crop);

    if (!canvas) {
        return null;
    }

    const atlas = new THREE.CanvasTexture(canvas);
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.flipY = true;
    atlas.needsUpdate = true;

    return atlas;
}

/**
 * A mesh left outside the garment (for example an unparented button exported far from the shirt) would
 * stretch the centering box and push the shirt out of the camera.
 */
function detachOutliers(root: THREE.Object3D) {
    root.updateMatrixWorld(true);
    const meshes: THREE.Mesh[] = [];
    root.traverse((object) => {
        if (isMesh(object)) {
            meshes.push(object);
        }
    });

    if (meshes.length < 2) {
        return;
    }

    const boxes = new Map<THREE.Mesh, THREE.Box3>();
    let primary = meshes[0];
    let primarySize = 0;

    for (const mesh of meshes) {
        const box = new THREE.Box3().setFromObject(mesh);
        boxes.set(mesh, box);
        const size = box.getSize(new THREE.Vector3()).length();

        if (size > primarySize) {
            primary = mesh;
            primarySize = size;
        }
    }

    const origin = boxes.get(primary)!.getCenter(new THREE.Vector3());
    const limit = Math.max(primarySize * 2, 0.01);

    for (const mesh of meshes) {
        if (mesh === primary) {
            continue;
        }

        const center = boxes.get(mesh)!.getCenter(new THREE.Vector3());

        if (center.distanceTo(origin) > limit || HELPER_MESH.test(mesh.name)) {
            mesh.removeFromParent();
            eachMaterial(mesh.material, (material) => material.dispose());
        }
    }
}

/** The arm past the sleeve seam. Body vertices are never sleeves. */

type SleeveSide = {
    start: THREE.Vector3;
    axis: THREE.Vector3;
    up: THREE.Vector3;
    side: THREE.Vector3;
    seam: number[];
    cuff: number[];
    rim: number[];
    reach: number;
    circumference: number;
    /** Smallest seam position. The sleeve tube starts here at every angle, so the print goes around the arm. */
    minSeam: number;
    /** Along-axis ends of the shell. The low end is the shoulder cap; the high end is the cuff. */
    shoulderAlong: number;
    cuffAlong: number;
};

/** One arm read from both shells, the left one mirrored across the centre line. */
type SleeveRig = { arm: SleeveSide; centerX: number; stretch: number };

const SLEEVE_BINS = 48;
const scratchOffset = new THREE.Vector3();
const scratchRadial = new THREE.Vector3();

function fillBins(values: number[], present: boolean[]) {
    const known = present
        .map((value, index) => (value ? index : -1))
        .filter((index) => index >= 0);

    if (known.length === 0) {
        return false;
    }

    for (let bin = 0; bin < SLEEVE_BINS; bin += 1) {
        if (present[bin]) {
            continue;
        }

        let before = bin;
        let after = bin;
        let back = 0;
        let forward = 0;

        while (
            !present[(before + SLEEVE_BINS) % SLEEVE_BINS] &&
            back < SLEEVE_BINS
        ) {
            before -= 1;
            back += 1;
        }

        while (!present[after % SLEEVE_BINS] && forward < SLEEVE_BINS) {
            after += 1;
            forward += 1;
        }

        const low = values[(before + SLEEVE_BINS) % SLEEVE_BINS];
        const high = values[after % SLEEVE_BINS];
        values[bin] =
            (low * forward + high * back) / Math.max(1, back + forward);
    }

    return true;
}

function envelopeBins(
    values: number[],
    pick: (a: number, b: number) => number,
    radius = 2,
) {
    const copy = values.slice();

    for (let bin = 0; bin < SLEEVE_BINS; bin += 1) {
        for (let offset = -radius; offset <= radius; offset += 1) {
            values[bin] = pick(
                values[bin],
                copy[(bin + offset + SLEEVE_BINS) % SLEEVE_BINS],
            );
        }
    }
}

function smoothBins(values: number[]) {
    const copy = values.slice();

    for (let bin = 0; bin < SLEEVE_BINS; bin += 1) {
        values[bin] =
            (copy[(bin + SLEEVE_BINS - 1) % SLEEVE_BINS] +
                copy[bin] * 2 +
                copy[(bin + 1) % SLEEVE_BINS]) /
            4;
    }
}

function sleeveAngle(side: SleeveSide, point: THREE.Vector3) {
    scratchOffset.copy(point).sub(side.start);
    const along = scratchOffset.dot(side.axis);
    scratchRadial.copy(scratchOffset).addScaledVector(side.axis, -along);

    return {
        along,
        radius: scratchRadial.length(),
        angle: Math.atan2(
            scratchRadial.dot(side.side),
            scratchRadial.dot(side.up),
        ),
    };
}

/**
 * Reads each arm from the sleeve shell: the line from the shoulder end to the cuff end is the
 * arm's axis, and every vertex is described by how far along it is and the angle around it.
 * The seam and cuff positions at each angle come from the shell itself.
 */
function buildSleeveRig(
    meshes: THREE.Mesh[],
    bounds: WorldBounds,
    aspect: number,
): SleeveRig | null {
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const groups: THREE.Vector3[][] = [[], []];

    for (const mesh of meshes) {
        if (!/fabric[\s_]*2/i.test(mesh.name)) {
            continue;
        }

        const position = mesh.geometry.getAttribute('position') as
            | THREE.BufferAttribute
            | undefined;

        if (!position) {
            continue;
        }

        for (let vertex = 0; vertex < position.count; vertex += 1) {
            const world = new THREE.Vector3()
                .fromBufferAttribute(position, vertex)
                .applyMatrix4(mesh.matrixWorld);
            groups[world.x < centerX ? 0 : 1].push(
                world.x < centerX ? world.setX(centerX * 2 - world.x) : world,
            );
        }
    }

    const build = (points: THREE.Vector3[]): SleeveSide | null => {
        if (points.length < 24) {
            return null;
        }

        const sorted = points
            .slice()
            .sort((a, b) => Math.abs(a.x - centerX) - Math.abs(b.x - centerX));
        const count = Math.max(3, Math.floor(sorted.length * 0.12));
        const start = new THREE.Vector3();
        const end = new THREE.Vector3();

        for (let index = 0; index < count; index += 1) {
            start.add(sorted[index]);
            end.add(sorted[sorted.length - 1 - index]);
        }

        start.multiplyScalar(1 / count);
        end.multiplyScalar(1 / count);
        const axis = end.clone().sub(start);
        const armLength = axis.length();

        if (armLength < 1e-4) {
            return null;
        }

        axis.multiplyScalar(1 / armLength);
        let up = new THREE.Vector3(0, 1, 0).addScaledVector(axis, -axis.y);

        if (up.length() < 0.2) {
            up = new THREE.Vector3(0, 0, 1).addScaledVector(axis, -axis.z);
        }

        up.normalize();
        const side = new THREE.Vector3().crossVectors(axis, up).normalize();

        if (side.z < 0) {
            side.negate();
        }

        const result: SleeveSide = {
            start,
            axis,
            up,
            side,
            seam: new Array(SLEEVE_BINS).fill(Infinity),
            cuff: new Array(SLEEVE_BINS).fill(-Infinity),
            rim: new Array(SLEEVE_BINS).fill(0),
            reach: 0,
            circumference: 0,
            minSeam: 0,
            shoulderAlong: Infinity,
            cuffAlong: -Infinity,
        };

        for (const point of points) {
            const { along, radius, angle } = sleeveAngle(result, point);
            const bin = Math.min(
                SLEEVE_BINS - 1,
                Math.floor(((angle + Math.PI) / (Math.PI * 2)) * SLEEVE_BINS),
            );
            result.seam[bin] = Math.min(result.seam[bin], along);
            result.cuff[bin] = Math.max(result.cuff[bin], along);
            result.rim[bin] = Math.max(result.rim[bin], radius);
            result.reach = Math.max(result.reach, radius);
            result.shoulderAlong = Math.min(result.shoulderAlong, along);
            result.cuffAlong = Math.max(result.cuffAlong, along);
        }

        // Some angles miss the shoulder edge, so their nearest shell vertex sits far down the arm.
        // Those bins are spikes. Drop them and let the real shoulder bins fill the gap.
        const shoulderSamples = result.seam
            .filter((value) => Number.isFinite(value))
            .sort((a, b) => a - b);
        const shoulder =
            shoulderSamples[Math.floor(shoulderSamples.length * 0.3)] ?? 0;
        const seamLimit = shoulder + armLength * 0.12;

        for (let bin = 0; bin < SLEEVE_BINS; bin += 1) {
            if (result.seam[bin] > seamLimit) {
                result.seam[bin] = Infinity;
            }
        }

        const present = result.seam.map((value) => Number.isFinite(value));

        if (
            !fillBins(result.seam, present) ||
            !fillBins(result.cuff, present) ||
            !fillBins(result.rim, present)
        ) {
            return null;
        }

        // A sparse shell leaves gaps along its edge, which only ever push a bin's seam down the arm.
        // The lower envelope of a wide neighbourhood pulls those gaps back to the shoulder before smoothing.
        envelopeBins(result.seam, Math.min, 8);
        envelopeBins(result.cuff, Math.max);
        envelopeBins(result.rim, Math.max, 4);

        for (let pass = 0; pass < 16; pass += 1) {
            smoothBins(result.seam);
            smoothBins(result.cuff);
            smoothBins(result.rim);
        }

        result.minSeam = result.seam.reduce(
            (lowest, value) => Math.min(lowest, value),
            Infinity,
        );

        for (let bin = 0; bin < SLEEVE_BINS; bin += 1) {
            const next = (bin + 1) % SLEEVE_BINS;
            const a = ((bin + 0.5) / SLEEVE_BINS) * Math.PI * 2;
            const b = ((next + 0.5) / SLEEVE_BINS) * Math.PI * 2;
            const dx =
                result.rim[next] * Math.sin(b) - result.rim[bin] * Math.sin(a);
            const dy =
                result.rim[next] * Math.cos(b) - result.rim[bin] * Math.cos(a);
            result.circumference += Math.hypot(dx, dy);
        }

        return result;
    };

    const arm = build([...groups[0], ...groups[1]]);

    // The flat sleeve is `aspect` times wider than it is tall, and it wraps once around the cuff.
    // One texture unit of height is therefore circumference / aspect of the arm's length.
    return arm
        ? { arm, centerX, stretch: aspect / Math.max(arm.circumference, 1e-4) }
        : null;
}

function sleeveCoords(side: SleeveSide, point: THREE.Vector3) {
    const { along, radius, angle } = sleeveAngle(side, point);
    const f = ((angle + Math.PI) / (Math.PI * 2)) * SLEEVE_BINS - 0.5;
    const first = Math.floor(f);
    const mix = f - first;
    const a = ((first % SLEEVE_BINS) + SLEEVE_BINS) % SLEEVE_BINS;
    const b = (a + 1) % SLEEVE_BINS;
    const seam = side.seam[a] * (1 - mix) + side.seam[b] * mix;
    const cuff = side.cuff[a] * (1 - mix) + side.cuff[b] * mix;
    const rim = side.rim[a] * (1 - mix) + side.rim[b] * mix;

    return {
        along,
        radius,
        seam,
        cuff,
        rim,
        u: (() => {
            // The crest is the light cap. The logo sits just in front of it, on the outer side.
            const shifted = 0.5 + (angle - 0.95) / (Math.PI * 2);

            return shifted - Math.floor(shifted);
        })(),
        drop: Math.max(0, cuff - along),
    };
}

/**
 * The sleeve piece covers three quarters of the arm. Past its edge the last row of the print is stretched
 * on, which suits plain cloth; a pattern would smear, so it is mirrored back into the piece instead.
 */
export function intoTile(value: number, repeat: boolean): number {
    const folded = value < 0 ? -value : value > 1 ? 2 - value : value;

    return THREE.MathUtils.clamp(repeat ? folded : value, 0, 1);
}

function worldPoints(mesh: THREE.Mesh): THREE.Vector3[] {
    const position = mesh.geometry.getAttribute('position');

    return Array.from({ length: position.count }, (_, index) =>
        new THREE.Vector3()
            .fromBufferAttribute(position as THREE.BufferAttribute, index)
            .applyMatrix4(mesh.matrixWorld),
    );
}

/**
 * Ignore the GLB unwrap. Front-facing triangles sample the left half of the sheet,
 * back-facing triangles sample the right half, using the garment's height and width.
 * With a sleeve rig, the arms are unwrapped around their own axis into the sleeve tiles.
 */
export function projectSheetUvs(
    mesh: THREE.Mesh,
    printable: THREE.Mesh[],
    bounds: WorldBounds,
    fit: PrintFit,
    mapSleeves = false,
    rig: SleeveRig | null = null,
    repeatSleeves = false,
) {
    const source = mesh.geometry;
    const position = source.getAttribute('position');
    const sourceNormal = source.getAttribute('normal');
    const index = source.getIndex();
    const triangleCount = index ? index.count / 3 : position.count / 3;
    const positionList: number[] = [];
    const normalList: number[] = [];
    const uvList: number[] = [];
    const width = Math.max(bounds.maxX - bounds.minX, 1e-4);
    const height = Math.max(bounds.maxY - bounds.minY, 1e-4);
    const sleeveEdge = 0.145;
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const arm = mapSleeves && rig ? rig.arm : null;
    const sleeveProbe = new THREE.Vector3();
    const mirrorProbe = new THREE.Vector3();
    let sleeveMinZ = Number.POSITIVE_INFINITY;
    let sleeveMaxZ = Number.NEGATIVE_INFINITY;

    for (
        let vertexIndex = 0;
        vertexIndex < (position as THREE.BufferAttribute).count;
        vertexIndex += 1
    ) {
        sleeveProbe
            .fromBufferAttribute(position as THREE.BufferAttribute, vertexIndex)
            .applyMatrix4(mesh.matrixWorld);
        const across = (sleeveProbe.x - bounds.minX) / width;
        const up = (sleeveProbe.y - bounds.minY) / height;

        if (
            (across < sleeveEdge || across > 1 - sleeveEdge) &&
            up > 0.5 &&
            up < 0.92
        ) {
            sleeveMinZ = Math.min(sleeveMinZ, sleeveProbe.z);
            sleeveMaxZ = Math.max(sleeveMaxZ, sleeveProbe.z);
        }
    }

    if (!Number.isFinite(sleeveMinZ) || sleeveMaxZ - sleeveMinZ < 1e-4) {
        sleeveMinZ = bounds.minZ;
        sleeveMaxZ = bounds.maxZ;
    }

    const sleeveDepth = Math.max(sleeveMaxZ - sleeveMinZ, 1e-4);
    mesh.updateMatrixWorld(true);
    const bodyPiece = mapSleeves && !pointIsSleeve(mesh.name);
    // Every body piece reads the print through one shared frame. Measured on its own box, a small piece
    // such as the V-neck insert squeezes the whole front print into itself.
    const frame = bodyPiece
        ? printableWorldBounds(
              printable.filter((entry) => !pointIsSleeve(entry.name)),
          )
        : bounds;
    const frameWidth = Math.max(frame.maxX - frame.minX, 1e-4);
    const frameHeight = Math.max(frame.maxY - frame.minY, 1e-4);
    const roundBody = bodyPiece
        ? bodyGirth(
              printable
                  .filter((entry) => !pointIsSleeve(entry.name))
                  .flatMap(worldPoints),
          )
        : null;

    /** Mirrors the left arm onto the right one, so a single rig reads both. */
    const armCoords = (point: THREE.Vector3) => {
        mirrorProbe.copy(point);

        if (point.x < centerX) {
            mirrorProbe.setX(centerX * 2 - point.x);
        }

        return sleeveCoords(arm!, mirrorProbe);
    };

    // The sleeve test goes by mesh for now. The point is part of the signature so each caller says where it is asking.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const sleeveAt = (_point: THREE.Vector3): boolean =>
        mapSleeves && pointIsSleeve(mesh.name);

    type Corner = {
        local: THREE.Vector3;
        world: THREE.Vector3;
        normal: THREE.Vector3;
    };

    const midpoint = (a: Corner, b: Corner): Corner => ({
        local: a.local.clone().lerp(b.local, 0.5),
        world: a.world.clone().lerp(b.world, 0.5),
        normal: a.normal.clone().add(b.normal).normalize(),
    });

    const emit = (corners: Corner[]) => {
        const center = new THREE.Vector3()
            .add(corners[0].world)
            .add(corners[1].world)
            .add(corners[2].world)
            .multiplyScalar(1 / 3);
        const faceDirection = new THREE.Vector3().crossVectors(
            corners[1].world.clone().sub(corners[0].world),
            corners[2].world.clone().sub(corners[0].world),
        );
        const front = faceDirection.z >= 0;
        const sleeveTriangle = sleeveAt(center);
        const armU = [0, 0, 0];
        const armN = [0, 0, 0];

        if (sleeveTriangle && arm) {
            for (let cornerIndex = 0; cornerIndex < 3; cornerIndex += 1) {
                const coords = armCoords(corners[cornerIndex].world);
                const span = Math.max(arm.cuffAlong - arm.shoulderAlong, 1e-4);
                const fromShoulder = THREE.MathUtils.clamp(
                    (coords.along - arm.shoulderAlong) / span,
                    0,
                    1,
                );
                armU[cornerIndex] = coords.u;
                // The shoulder keeps the light cap. The piece is 25% smaller and sits on the cuff.
                armN[cornerIndex] = intoTile(
                    (fromShoulder - 0.25) / 0.75,
                    repeatSleeves,
                );
            }

            if (Math.max(...armU) - Math.min(...armU) > 0.5) {
                const highCount = armU.filter((value) => value > 0.5).length;

                for (let cornerIndex = 0; cornerIndex < 3; cornerIndex += 1) {
                    if (highCount >= 2 && armU[cornerIndex] <= 0.5) {
                        armU[cornerIndex] += 1;
                    } else if (highCount < 2 && armU[cornerIndex] > 0.5) {
                        armU[cornerIndex] -= 1;
                    }
                }
            }
        }

        for (let cornerIndex = 0; cornerIndex < 3; cornerIndex += 1) {
            const { local, world, normal } = corners[cornerIndex];
            positionList.push(local.x, local.y, local.z);
            normalList.push(normal.x, normal.y, normal.z);
            const across = THREE.MathUtils.clamp(
                (world.x - frame.minX) / frameWidth,
                0,
                1,
            );
            const up = THREE.MathUtils.clamp(
                (world.y - frame.minY) / frameHeight,
                0,
                1,
            );

            if (sleeveTriangle && arm) {
                const around = (armU[cornerIndex] - 0.5) / 0.75 + 0.5;
                const tileU = intoTile(around, repeatSleeves);
                const v = 0.012 + (1 - armN[cornerIndex]) * (0.5 - 0.024);
                uvList.push((center.x < centerX ? 0 : 0.5) + tileU * 0.5, v);
            } else if (sleeveTriangle) {
                const along =
                    across < 0.5
                        ? (sleeveEdge - across) / sleeveEdge
                        : (across - (1 - sleeveEdge)) / sleeveEdge;
                const around = THREE.MathUtils.clamp(
                    (world.z - sleeveMinZ) / sleeveDepth,
                    0,
                    1,
                );
                uvList.push(
                    (across < 0.5 ? 0 : 0.5) + around * 0.5,
                    (1 - THREE.MathUtils.clamp(along, 0, 1)) * 0.5,
                );
            } else if (mapSleeves) {
                const roundAcross = roundBody
                    ? roundBody(world.x, world.y)
                    : across;
                const fittedAcross = THREE.MathUtils.clamp(
                    (roundAcross - 0.5) * fit.scaleX + 0.5 + fit.offsetX,
                    0,
                    1,
                );
                const fittedUp = THREE.MathUtils.clamp(
                    (up - 0.5) * fit.scaleY + 0.5 + fit.offsetY,
                    0,
                    1,
                );
                uvList.push(
                    front ? fittedAcross * 0.5 : 0.5 + (1 - fittedAcross) * 0.5,
                    0.5 + fittedUp * 0.5,
                );
            } else {
                const fittedAcross = THREE.MathUtils.clamp(
                    (across - 0.5) * fit.scaleX + 0.5 + fit.offsetX,
                    0,
                    1,
                );
                const fittedUp = THREE.MathUtils.clamp(
                    (up - 0.5) * fit.scaleY + 0.5 + fit.offsetY,
                    0,
                    1,
                );
                uvList.push(
                    front ? fittedAcross * 0.5 : 0.5 + (1 - fittedAcross) * 0.5,
                    fittedUp,
                );
            }
        }
    };

    const faceOf = (corners: Corner[]) =>
        new THREE.Vector3().crossVectors(
            corners[1].world.clone().sub(corners[0].world),
            corners[2].world.clone().sub(corners[0].world),
        );

    const withWinding = (corners: Corner[], reference: THREE.Vector3) =>
        faceOf(corners).dot(reference) < 0
            ? [corners[0], corners[2], corners[1]]
            : corners;

    const lerpCorner = (a: Corner, b: Corner, t: number): Corner => ({
        local: a.local.clone().lerp(b.local, t),
        world: a.world.clone().lerp(b.world, t),
        normal: a.normal.clone().lerp(b.normal, t).normalize(),
    });

    /** Where the seam crosses an edge. The two ends are already known to disagree. */
    const seamT = (a: Corner, b: Corner) => {
        const start = sleeveAt(a.world);
        let low = 0;
        let high = 1;

        for (let step = 0; step < 14; step += 1) {
            const mid = (low + high) / 2;

            if (sleeveAt(a.world.clone().lerp(b.world, mid)) === start) {
                low = mid;
            } else {
                high = mid;
            }
        }

        return (low + high) / 2;
    };

    const subdivide = (
        corners: Corner[],
        depth: number,
        reference: THREE.Vector3,
    ) => {
        const ab = midpoint(corners[0], corners[1]);
        const bc = midpoint(corners[1], corners[2]);
        const ca = midpoint(corners[2], corners[0]);
        split([corners[0], ab, ca], depth + 1, reference);
        split([ab, corners[1], bc], depth + 1, reference);
        split([ca, bc, corners[2]], depth + 1, reference);
        split([ab, bc, ca], depth + 1, reference);
    };

    /**
     * Cut a triangle where it crosses the seam, instead of painting the whole triangle
     * one way or the other. A few levels of subdivision first, so a curved seam is locally straight.
     */
    const split = (
        corners: Corner[],
        depth: number,
        reference: THREE.Vector3,
    ) => {
        if (arm && depth < 8) {
            const states = corners.map((entry) => sleeveAt(entry.world));
            const mixed = states[0] !== states[1] || states[1] !== states[2];
            const center = new THREE.Vector3()
                .add(corners[0].world)
                .add(corners[1].world)
                .add(corners[2].world)
                .multiplyScalar(1 / 3);

            if (mixed || sleeveAt(center) !== states[0]) {
                if (!mixed || depth < 3) {
                    if (depth < 4) {
                        subdivide(corners, depth, reference);
                    } else {
                        emit(corners);
                    }

                    return;
                }

                const odd =
                    states[1] === states[2]
                        ? 0
                        : states[0] === states[2]
                          ? 1
                          : 2;
                const next = (odd + 1) % 3;
                const prev = (odd + 2) % 3;
                const onNext = lerpCorner(
                    corners[odd],
                    corners[next],
                    seamT(corners[odd], corners[next]),
                );
                const onPrev = lerpCorner(
                    corners[odd],
                    corners[prev],
                    seamT(corners[odd], corners[prev]),
                );
                emit(withWinding([corners[odd], onNext, onPrev], reference));
                emit(
                    withWinding(
                        [onNext, corners[next], corners[prev]],
                        reference,
                    ),
                );
                emit(withWinding([onNext, corners[prev], onPrev], reference));

                return;
            }
        }

        emit(corners);
    };

    const read = (vertex: number): Corner => {
        const local = new THREE.Vector3().fromBufferAttribute(
            position as THREE.BufferAttribute,
            vertex,
        );
        const world = local.clone().applyMatrix4(mesh.matrixWorld);
        const normal = sourceNormal
            ? new THREE.Vector3(
                  sourceNormal.getX(vertex),
                  sourceNormal.getY(vertex),
                  sourceNormal.getZ(vertex),
              )
            : new THREE.Vector3();

        return { local, world, normal };
    };

    for (let triangle = 0; triangle < triangleCount; triangle += 1) {
        const corners = [0, 1, 2].map((offset) =>
            read(
                index
                    ? index.getX(triangle * 3 + offset)
                    : triangle * 3 + offset,
            ),
        );

        if (!sourceNormal) {
            const face = new THREE.Vector3()
                .crossVectors(
                    corners[1].world.clone().sub(corners[0].world),
                    corners[2].world.clone().sub(corners[0].world),
                )
                .normalize();
            corners.forEach((entry) => entry.normal.copy(face));
        }

        split(corners, 0, faceOf(corners));
    }

    const positions = new Float32Array(positionList);
    const normals = new Float32Array(normalList);
    const uvs = new Float32Array(uvList);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    mesh.geometry = geometry;
    mesh.userData.projectedGeometry = true;
}

/**
 * Sleeves are part of the body mesh, so the outer upper vertices take a tint from the sleeve panels.
 * A real sleeve unwrap needs a model with one UV island per panel.
 */
function paintSleeveTint(mesh: THREE.Mesh, left: string, right: string) {
    const uv = mesh.geometry.getAttribute('uv');

    if (!uv) {
        return;
    }

    const leftColor = new THREE.Color(left);
    const rightColor = new THREE.Color(right);
    const neutral = new THREE.Color('#ffffff');
    const colors = new Float32Array(uv.count * 3);

    for (let index = 0; index < uv.count; index += 1) {
        const u = uv.getX(index);
        const v = uv.getY(index);
        const sleeve = v < 0.5;
        const tint = !sleeve ? neutral : u < 0.5 ? leftColor : rightColor;
        colors[index * 3] = tint.r;
        colors[index * 3 + 1] = tint.g;
        colors[index * 3 + 2] = tint.b;
    }

    mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

export type WorldBounds = {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
};

/** Drop helper geometry and meshes left outside the garment, then return the parts that take a print. */
export function isolatePrintableMeshes(root: THREE.Object3D): THREE.Mesh[] {
    detachOutliers(root);
    const printable: THREE.Mesh[] = [];
    root.traverse((object) => {
        if (isMesh(object) && !isTrimMesh(object.name)) {
            printable.push(object);
        }
    });

    return printable;
}

export function printableWorldBounds(meshes: THREE.Mesh[]): WorldBounds {
    const bounds = {
        minX: Infinity,
        maxX: -Infinity,
        minY: Infinity,
        maxY: -Infinity,
        minZ: Infinity,
        maxZ: -Infinity,
    };

    for (const mesh of meshes) {
        const box = new THREE.Box3().setFromObject(mesh);
        bounds.minX = Math.min(bounds.minX, box.min.x);
        bounds.maxX = Math.max(bounds.maxX, box.max.x);
        bounds.minY = Math.min(bounds.minY, box.min.y);
        bounds.maxY = Math.max(bounds.maxY, box.max.y);
        bounds.minZ = Math.min(bounds.minZ, box.min.z);
        bounds.maxZ = Math.max(bounds.maxZ, box.max.z);
    }

    return bounds;
}

export default function ShirtModel({
    color,
    rotation,
    designUrl,
    modelPath,
    trimColor = '#ffffff',
    layout = 'full',
    fit,
    collarUrl = null,
    sleeveTint = null,
    mapSleeves = false,
    repeatSleeves = false,
    regionPreview = false,
}: Props) {
    const sourceTexture = useLoader(
        THREE.TextureLoader,
        designUrl || EMPTY_TEXTURE,
    );
    const collarTexture = useLoader(
        THREE.TextureLoader,
        collarUrl || EMPTY_TEXTURE,
    );
    const hasDesign = !!designUrl;
    const hasCollar = !!collarUrl;
    const { scene: sourceScene } = useGLTF(modelPath || DEFAULT_MODEL_PATH);
    const crop = fit?.crop ?? DEFAULT_PRINT_FIT.crop;
    const scaleX = fit?.scaleX ?? DEFAULT_PRINT_FIT.scaleX;
    const scaleY = fit?.scaleY ?? DEFAULT_PRINT_FIT.scaleY;
    const offsetX = fit?.offsetX ?? DEFAULT_PRINT_FIT.offsetX;
    const offsetY = fit?.offsetY ?? DEFAULT_PRINT_FIT.offsetY;
    const sheetFit = useMemo<PrintFit>(
        () => ({ crop, scaleX, scaleY, offsetX, offsetY }),
        [crop, scaleX, scaleY, offsetX, offsetY],
    );

    const scene = useMemo(() => {
        const cloned = sourceScene.clone(true);
        cloned.traverse((object) => {
            if (!isMesh(object)) {
                return;
            }

            object.material = cloneMaterials(object.material);
        });
        const printable = isolatePrintableMeshes(cloned);

        if (regionPreview) {
            const bounds = printableWorldBounds(printable);
            cloned.updateMatrixWorld(true);
            cloned.traverse((object) => {
                if (isMesh(object)) {
                    paintRegionPreview(
                        object,
                        Number.isFinite(bounds.minX) ? bounds : null,
                    );
                }
            });
        } else if (layout === 'sheet') {
            const bounds = printableWorldBounds(printable);

            if (Number.isFinite(bounds.minX)) {
                const rig = mapSleeves
                    ? buildSleeveRig(
                          printable,
                          bounds,
                          sleeveAspect(designUrl ?? null),
                      )
                    : null;
                const repeat =
                    repeatSleeves || hasPatternedSleeves(designUrl ?? null);

                for (const mesh of printable) {
                    projectSheetUvs(
                        mesh,
                        printable,
                        bounds,
                        sheetFit,
                        mapSleeves,
                        rig,
                        repeat,
                    );
                }
            }
        }

        return cloned;
    }, [
        sourceScene,
        layout,
        sheetFit,
        mapSleeves,
        repeatSleeves,
        regionPreview,
        designUrl,
    ]);

    const printTexture = useMemo(() => {
        if (!hasDesign || layout !== 'sheet' || mapSleeves) {
            return sourceTexture;
        }

        const image = sourceTexture.image as SheetImage | undefined;

        if (typeof document === 'undefined' || !image?.width || !image.height) {
            return sourceTexture;
        }

        return buildSheetAtlas(image, crop) ?? sourceTexture;
    }, [hasDesign, layout, sourceTexture, crop, mapSleeves]);

    useEffect(() => {
        return () => {
            scene.traverse((object) => {
                if (!isMesh(object)) {
                    return;
                }

                eachMaterial(object.material, (material) => material.dispose());

                if (object.userData.projectedGeometry) {
                    object.geometry.dispose();
                }
            });
        };
    }, [scene]);

    useEffect(() => {
        if (printTexture === sourceTexture) {
            return;
        }

        return () => {
            printTexture.dispose();
        };
    }, [printTexture, sourceTexture]);

    useEffect(() => {
        // Textures are three.js objects, and setting flipY, colorSpace and needsUpdate on them is how they are configured.
        /* eslint-disable react-hooks/immutability */
        if (hasDesign) {
            printTexture.flipY = true;
            printTexture.colorSpace = THREE.SRGBColorSpace;
            printTexture.needsUpdate = true;
        }

        if (hasCollar) {
            collarTexture.flipY = true;
            collarTexture.colorSpace = THREE.SRGBColorSpace;
            collarTexture.needsUpdate = true;
        }
        /* eslint-enable react-hooks/immutability */

        scene.traverse((object) => {
            if (!isMesh(object)) {
                return;
            }

            const collar = isCollarMesh(object.name);
            const trim = isHardTrim(object.name) || (collar && !hasCollar);
            const tintSleeves =
                !regionPreview &&
                layout === 'sheet' &&
                sleeveTint !== null &&
                object.userData.projectedGeometry === true;

            if (tintSleeves && sleeveTint) {
                paintSleeveTint(object, sleeveTint.left, sleeveTint.right);
            }

            eachMaterial(object.material, (material) => {
                material.roughness = 0.85;
                material.metalness = 0.1;
                material.vertexColors = regionPreview || tintSleeves;
                // The inside shows through the neck. Drawn on one side only, the shirt has a hole there.
                material.side = THREE.DoubleSide;

                if (regionPreview) {
                    material.color = new THREE.Color('#ffffff');
                    material.map = null;
                } else if (trim) {
                    material.color = new THREE.Color(trimColor);
                    material.map = null;
                } else if (collar && hasCollar) {
                    material.color = new THREE.Color('#ffffff');
                    material.map = collarTexture;
                } else if (hasDesign) {
                    material.color = new THREE.Color('#ffffff');
                    material.map = printTexture;
                } else {
                    material.color = new THREE.Color(color);
                    material.map = null;
                }

                material.needsUpdate = true;
            });
        });
    }, [
        scene,
        color,
        trimColor,
        printTexture,
        hasDesign,
        collarTexture,
        hasCollar,
        layout,
        sleeveTint,
        regionPreview,
        mapSleeves,
    ]);

    return (
        <Center>
            <primitive object={scene} rotation={[0, rotation, 0]} scale={2} />
        </Center>
    );
}
