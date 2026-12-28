import * as THREE from 'three';
import {
    isolatePrintableMeshes,
    mapSheetOntoGarment,
} from '@/components/apparel/ShirtModel';
import { loadGarmentTemplate } from '@/lib/garment-template';
import { DEFAULT_MODEL_PATH } from '@/lib/print-atlas';
import { composeSheetPreview } from '@/lib/print-sheet';

export type GarmentArtwork = {
    url: string;
    /** True when the picture is a studio print sheet: front and back on top, sleeves below. */
    sheet?: boolean;
    /** True when a background pattern is printed on the sleeves. */
    patternedSleeves?: boolean;
};

/** Private design files need the session cookie, so they are fetched here and handed on as a blob URL. */
export async function localDesignUrl(url: string): Promise<string | null> {
    try {
        const response = await fetch(url, { credentials: 'same-origin' });

        if (!response.ok) {
            return null;
        }

        return URL.createObjectURL(await response.blob());
    } catch {
        return null;
    }
}

/** Studio orders already store a print sheet. An upload is composed the same way the order form does. */
export async function textureFor(
    request: { modelPath?: string | null; sheet?: boolean },
    blobUrl: string | null,
): Promise<{ url: string | null; sheet: boolean }> {
    if (!blobUrl) {
        return { url: null, sheet: false };
    }

    if (request.sheet) {
        return { url: blobUrl, sheet: true };
    }

    try {
        const template = await loadGarmentTemplate(
            request.modelPath || DEFAULT_MODEL_PATH,
        ).catch(() => null);
        const atlas = await composeSheetPreview(blobUrl, undefined, template);

        if (atlas) {
            return { url: atlas, sheet: true };
        }
    } catch {
        // A photo or a single picture stays on the model's own UVs.
    }

    return { url: blobUrl, sheet: false };
}

/**
 * Lays an order's artwork on a garment that is not in a scene yet, and returns the texture for its cloth.
 * Null when the picture cannot be loaded; the garment is then left as it was.
 */
export async function dressGarment(
    garment: THREE.Object3D,
    modelPath: string,
    artwork: GarmentArtwork,
): Promise<THREE.Texture | null> {
    const blobUrl = await localDesignUrl(artwork.url);

    try {
        const { url, sheet } = await textureFor(
            { modelPath, sheet: artwork.sheet },
            blobUrl,
        );

        if (!url) {
            return null;
        }

        const texture = await new THREE.TextureLoader().loadAsync(url);

        texture.colorSpace = THREE.SRGBColorSpace;

        if (sheet) {
            mapSheetOntoGarment(isolatePrintableMeshes(garment), {
                designUrl: url,
                mapSleeves: true,
                repeatSleeves: artwork.patternedSleeves,
            });
        }

        return texture;
    } catch {
        return null;
    } finally {
        if (blobUrl) {
            URL.revokeObjectURL(blobUrl);
        }
    }
}
