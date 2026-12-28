import { Canvas, useThree } from '@react-three/fiber';
import { Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import ShirtModel from '@/components/apparel/ShirtModel';
import { loadGarmentTemplate } from '@/lib/garment-template';
import { DEFAULT_MODEL_PATH } from '@/lib/print-atlas';
import { composeSheetPreview } from '@/lib/print-sheet';
import { canDraw3d } from '@/lib/webgl';

export type GarmentShotRequest = {
    modelPath?: string | null;
    colour: string;
    designUrl?: string | null;
    sheet?: boolean;
    /** True when a background pattern is printed on the sleeves. */
    patternedSleeves?: boolean;
};

const WIDTH = 840;
const HEIGHT = 600;

/** Front on the left, back on the right, each turned a little towards the other so they read as solid. */
const VIEWS = [
    { x: -0.66, rotation: 0.28 },
    { x: 0.66, rotation: Math.PI - 0.28 },
];
const cache = new Map<string, string>();
let queue: Promise<unknown> = Promise.resolve();

function keyOf(request: GarmentShotRequest): string {
    return [
        request.modelPath ?? '',
        request.colour,
        request.designUrl ?? '',
        request.sheet ? 'sheet' : 'full',
        request.patternedSleeves ? 'patterned' : '',
    ].join('|');
}

async function localDesignUrl(url: string): Promise<string | null> {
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
async function textureFor(
    request: GarmentShotRequest,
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

function CaptureReady({ onReady }: { onReady: (dataUrl: string) => void }) {
    const { gl, scene, camera } = useThree();

    useEffect(() => {
        // A timer, not animation frames: a background tab can throttle frames so hard
        // that a frame count never finishes, and the still would stay on the poster.
        const timer = window.setTimeout(() => {
            gl.render(scene, camera);
            onReady(gl.domElement.toDataURL('image/png'));
        }, 700);

        return () => window.clearTimeout(timer);
        // Capture once. onReady is a new function on every Canvas render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gl, scene, camera]);

    return null;
}

function drawShot(
    request: GarmentShotRequest,
    designUrl: string | null,
    sheet: boolean,
): Promise<string> {
    return new Promise((resolve, reject) => {
        const host = document.createElement('div');
        host.setAttribute('aria-hidden', 'true');
        host.style.cssText = `position:fixed;left:0;top:0;width:${WIDTH}px;height:${HEIGHT}px;opacity:0;pointer-events:none;z-index:-1`;
        document.body.appendChild(host);

        const root = createRoot(host);
        let settled = false;

        const finish = (dataUrl?: string, error?: unknown) => {
            if (settled) {
                return;
            }

            settled = true;
            window.clearTimeout(timer);
            root.unmount();
            host.remove();

            if (dataUrl) {
                resolve(dataUrl);
            } else {
                reject(
                    error ?? new Error('The garment shot could not be drawn.'),
                );
            }
        };

        const timer = window.setTimeout(() => finish(), 15000);

        root.render(
            <Canvas
                gl={{
                    preserveDrawingBuffer: true,
                    alpha: true,
                    antialias: true,
                }}
                camera={{ position: [0, 0, 5.5], fov: 20 }}
                dpr={1}
                style={{ width: WIDTH, height: HEIGHT }}
                onCreated={({ gl }) => {
                    gl.setClearColor(0x000000, 0);
                }}
            >
                <ambientLight intensity={1.5} />
                <directionalLight position={[2, 5, 2]} intensity={2} />
                <Suspense fallback={null}>
                    {VIEWS.map((view) => (
                        <group key={view.x} position={[view.x, 0, 0]}>
                            <ShirtModel
                                color={request.colour}
                                rotation={view.rotation}
                                designUrl={designUrl}
                                modelPath={request.modelPath}
                                layout={sheet ? 'sheet' : 'full'}
                                mapSleeves={sheet}
                                repeatSleeves={request.patternedSleeves}
                            />
                        </group>
                    ))}
                    <CaptureReady onReady={(dataUrl) => finish(dataUrl)} />
                </Suspense>
            </Canvas>,
        );
    });
}

/** A still of the 3D garment, front and back, with the order's artwork on it when there is any. Cached for the session. */
export function garmentShot(request: GarmentShotRequest): Promise<string> {
    // Without this, every card would wait out the drawing timeout, one after another.
    if (!canDraw3d()) {
        return Promise.reject(new Error('This device cannot draw in 3D.'));
    }

    const key = keyOf(request);
    const hit = cache.get(key);

    if (hit) {
        return Promise.resolve(hit);
    }

    const job = queue.then(async () => {
        const cached = cache.get(key);

        if (cached) {
            return cached;
        }

        const blobUrl = request.designUrl
            ? await localDesignUrl(request.designUrl)
            : null;

        try {
            const texture = await textureFor(request, blobUrl);
            const dataUrl = await drawShot(request, texture.url, texture.sheet);
            cache.set(key, dataUrl);

            return dataUrl;
        } catch {
            // Not cached: the next visit to the page tries the artwork again.
            return await drawShot(
                { ...request, designUrl: null, sheet: false },
                null,
                false,
            );
        } finally {
            if (blobUrl) {
                URL.revokeObjectURL(blobUrl);
            }
        }
    });

    queue = job.then(
        () => undefined,
        () => undefined,
    );

    return job;
}
