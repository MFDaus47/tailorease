import { useEffect, useRef, useState } from 'react';
import { ButtonMark } from '@/components/atelier/ButtonMark';
import type { GarmentArtwork } from '@/lib/garment-artwork';
import { cn } from '@/lib/utils';

type Handle = {
    setProgress: (p: number) => void;
    setColour: (c: string) => void;
    dispose: () => void;
};

type Props = {
    /** URL of a .glb. Without one only the poster is shown. */
    model: string | null;
    /** A render of the same model. It shows first, and stays if 3D cannot run. */
    poster?: string | null;
    /** The poster is in another colour than the garment, so it is kept for when 3D cannot run. */
    posterOffColour?: boolean;
    colour: string;
    /** The order's design, printed on the cloth. In build mode it shows faintly on the part not sewn yet. `colour` is used if it cannot load. */
    artwork?: GarmentArtwork | null;
    /** sway: swings slowly either side of a three-quarter view, so no frame is a bad angle. build: sewn from the hem up to `progress` (0 to 1), the rest drawn as stitch lines. */
    mode?: 'sway' | 'build';
    progress?: number;
    /** Colour of the stitch lines in build mode. */
    line?: string;
    /** The view it swings around, in radians (0 is straight on). */
    angle?: number;
    /** Make the garment a little larger or smaller in its frame. */
    zoom?: number;
    /** Start straight away instead of waiting for the browser to be idle. */
    eager?: boolean;
    /** Classes for the poster picture, to match a tile's own image. */
    posterClass?: string;
    /** What a screen reader hears for the picture. */
    label: string;
    className?: string;
};

/** Same parts the designer preview keeps a solid trim colour (white), so the tile matches it. */
const TRIM_MESH = /collar|placket|button|lining/i;
const TRIM_COLOUR = '#ffffff';

const reducedMotion = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Phones that would struggle, or people who asked to save data, get the poster only. */
function lowEnd(): boolean {
    const nav = navigator as Navigator & {
        deviceMemory?: number;
        connection?: { saveData?: boolean };
    };

    return (
        (nav.hardwareConcurrency !== undefined &&
            nav.hardwareConcurrency <= 2) ||
        (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) ||
        nav.connection?.saveData === true
    );
}

// One download per model, however many garments on the page use it.
const loaded = new Map<string, Promise<unknown>>();

/**
 * A garment in 3D that loads after the page has painted and once it is on screen, so the poster is what people see first.
 * It falls back to the poster when WebGL or the model fails, on weak devices, and under reduced motion
 * it shows one still frame. It stops drawing while off screen. Drag sideways to turn it.
 */
export function Garment3D({
    model,
    poster,
    posterOffColour = false,
    colour,
    artwork = null,
    mode = 'sway',
    progress = 1,
    line = '#d9ae55',
    angle,
    zoom = 1,
    eager = false,
    posterClass,
    label,
    className,
}: Props) {
    const host = useRef<HTMLDivElement>(null);
    const handle = useRef<Handle | null>(null);
    const latest = useRef({ progress, colour });
    const artworkUrl = artwork?.url;
    const artworkSheet = artwork?.sheet;
    const patternedSleeves = artwork?.patternedSleeves;
    const [ready, setReady] = useState(false);
    // Whether a live view can still be expected, so nothing else has to stand in for it.
    const [live, setLive] = useState(() => model !== null && !lowEnd());

    useEffect(() => {
        latest.current = { progress, colour };
        handle.current?.setProgress(progress);
        handle.current?.setColour(colour);
    }, [progress, colour]);

    useEffect(() => {
        const el = host.current;

        if (!el || !model || lowEnd()) {
            return;
        }

        let cancelled = false;
        let idle = 0;
        let timer = 0;

        const start = async () => {
            const [THREE, { GLTFLoader }] = await Promise.all([
                import('three'),
                import('three/examples/jsm/loaders/GLTFLoader.js'),
            ]);

            if (cancelled) {
                return;
            }

            let renderer: InstanceType<typeof THREE.WebGLRenderer>;

            try {
                renderer = new THREE.WebGLRenderer({
                    antialias: true,
                    alpha: true,
                    powerPreference: 'low-power',
                });

                if (!renderer.getContext()) {
                    throw new Error('no context');
                }
            } catch {
                setLive(false);

                return;
            }

            if (!loaded.has(model)) {
                loaded.set(model, new GLTFLoader().loadAsync(model));
            }

            const gltf = (await (
                loaded.get(model) as Promise<{
                    scene: InstanceType<typeof THREE.Group>;
                }>
            ).catch(() => null)) as {
                scene: InstanceType<typeof THREE.Group>;
            } | null;

            if (!gltf || cancelled) {
                loaded.delete(model);
                renderer.dispose();

                if (!cancelled) {
                    setLive(false);
                }

                return;
            }

            const garment = gltf.scene.clone(true);
            // The mapping code is only downloaded for an order that has a design.
            const print = artworkUrl
                ? await import('@/lib/garment-artwork')
                      .then(({ dressGarment }) =>
                          dressGarment(garment, model, {
                              url: artworkUrl,
                              sheet: artworkSheet,
                              patternedSleeves,
                          }),
                      )
                      .catch(() => null)
                : null;

            if (cancelled) {
                print?.dispose();
                renderer.dispose();

                return;
            }

            const build = mode === 'build';

            renderer.localClippingEnabled = true;
            renderer.setPixelRatio(
                Math.min(window.devicePixelRatio || 1, 1.75),
            );
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            renderer.domElement.setAttribute('aria-hidden', 'true');
            renderer.domElement.style.cssText =
                'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y';
            el.appendChild(renderer.domElement);

            const scene = new THREE.Scene();
            const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
            camera.position.set(0, 0.05, 7.6);
            scene.add(new THREE.HemisphereLight(0xfff6e6, 0x3a3f55, 1.7));
            const key = new THREE.DirectionalLight(0xffffff, 2.1);
            key.position.set(2.5, 4, 3);
            scene.add(key);
            const rim = new THREE.DirectionalLight(0xffe2b0, 0.9);
            rim.position.set(-3, 1, -2);
            scene.add(rim);

            const group = new THREE.Group();
            const box = new THREE.Box3().setFromObject(garment);
            const size = box.getSize(new THREE.Vector3());
            const centre = box.getCenter(new THREE.Vector3());
            const fit = (2.5 * zoom) / Math.max(size.x, size.y, size.z);

            garment.position.sub(centre);
            group.scale.setScalar(fit);
            group.add(garment);
            scene.add(group);
            const half = (size.y * fit) / 2;

            // Fabric below the line is solid; above it only stitch lines and a faint chalk fill are drawn.
            const planeDone = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
            const planeTodo = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
            const cloth: InstanceType<typeof THREE.MeshStandardMaterial>[] = [];
            const owned: { dispose: () => void }[] = print ? [print] : [];
            const meshes: InstanceType<typeof THREE.Mesh>[] = [];

            garment.traverse((object) => {
                if ((object as InstanceType<typeof THREE.Mesh>).isMesh) {
                    meshes.push(object as InstanceType<typeof THREE.Mesh>);
                }
            });

            for (const mesh of meshes) {
                const material = (
                    mesh.material as InstanceType<
                        typeof THREE.MeshStandardMaterial
                    >
                ).clone();

                const trim = TRIM_MESH.test(mesh.name);

                const printed = trim ? null : print;

                material.color?.set(
                    trim || printed ? TRIM_COLOUR : latest.current.colour,
                );
                material.map = printed;
                material.roughness = 0.88;
                material.metalness = 0;
                material.side = THREE.DoubleSide;

                if (build) {
                    material.clippingPlanes = [planeDone];
                }

                mesh.material = material;

                if (!trim && !printed) {
                    cloth.push(material);
                }

                owned.push(material);

                if (mesh.userData.projectedGeometry) {
                    owned.push(mesh.geometry);
                }

                if (build) {
                    const edges = new THREE.EdgesGeometry(mesh.geometry, 68);
                    const stitches = new THREE.LineDashedMaterial({
                        color: line,
                        dashSize: 0.012,
                        gapSize: 0.01,
                        clippingPlanes: [planeTodo],
                    });
                    const lines = new THREE.LineSegments(edges, stitches);

                    lines.computeLineDistances();
                    mesh.add(lines);

                    // The unmade part is basted paper: chalk, not the colour of the stitching.
                    const ghostMaterial = new THREE.MeshBasicMaterial({
                        color: printed ? 0xffffff : 0xefebdf,
                        map: printed,
                        transparent: true,
                        opacity: printed ? 0.45 : 0.1,
                        // One side only for a print, or the back's artwork would show through the front's.
                        side: printed ? THREE.FrontSide : THREE.DoubleSide,
                        depthWrite: false,
                        clippingPlanes: [planeTodo],
                    });

                    mesh.add(new THREE.Mesh(mesh.geometry, ghostMaterial));
                    owned.push(edges, stitches, ghostMaterial);
                }
            }

            const still = reducedMotion();
            let shown = still ? latest.current.progress : 0;
            let target = latest.current.progress;
            const home = angle ?? (build ? 0 : 0.3);
            let turn = home;
            let dragged = 0;

            const setLine = (p: number) => {
                const y = -half + p * half * 2;

                planeDone.constant = y;
                planeTodo.constant = -y;
            };

            const draw = () => {
                group.rotation.y = turn + dragged;
                renderer.render(scene, camera);
            };

            const resize = () => {
                const w = el.clientWidth || 300;
                const h = el.clientHeight || 300;

                renderer.setSize(w, h, false);
                camera.aspect = w / h;
                camera.updateProjectionMatrix();
                draw();
            };

            const resizeObserver = new ResizeObserver(resize);

            resizeObserver.observe(el);
            setLine(shown);
            resize();

            let visible = true;
            let last = performance.now();
            let raf = 0;
            let holding = false;

            const tick = (now: number) => {
                const dt = Math.min((now - last) / 1000, 0.05);

                last = now;

                if (!reducedMotion() && !holding) {
                    turn = build
                        ? Math.sin(now / 2600) * 0.42
                        : home + Math.sin(now / 2300) * 0.62;
                }

                if (Math.abs(shown - target) > 0.002) {
                    shown += (target - shown) * Math.min(1, dt * 2.4);
                } else {
                    shown = target;
                }

                setLine(shown);
                draw();
                raf =
                    visible && !document.hidden && !reducedMotion()
                        ? requestAnimationFrame(tick)
                        : 0;
            };

            const wake = () => {
                if (visible && !raf) {
                    last = performance.now();
                    raf = requestAnimationFrame(tick);
                }
            };

            const intersection = new IntersectionObserver(([entry]) => {
                visible = entry.isIntersecting;
                wake();
            });

            intersection.observe(el);
            document.addEventListener('visibilitychange', wake);

            // Dragging sideways turns the garment; it carries on turning when let go.
            let startX = 0;
            const down = (e: PointerEvent) => {
                holding = true;
                startX = e.clientX;
                el.setPointerCapture(e.pointerId);
            };
            const move = (e: PointerEvent) => {
                if (!holding) {
                    return;
                }

                dragged += (e.clientX - startX) * 0.012;
                startX = e.clientX;
                draw();
            };
            const up = () => {
                holding = false;
                wake();
            };

            el.addEventListener('pointerdown', down);
            el.addEventListener('pointermove', move);
            el.addEventListener('pointerup', up);
            el.addEventListener('pointercancel', up);

            handle.current = {
                setProgress: (p) => {
                    target = p;

                    if (reducedMotion()) {
                        shown = p;
                        setLine(p);
                        draw();
                    } else {
                        wake();
                    }
                },
                setColour: (c) => {
                    cloth.forEach((material) => material.color?.set(c));
                    draw();
                },
                dispose: () => {
                    cancelAnimationFrame(raf);
                    resizeObserver.disconnect();
                    intersection.disconnect();
                    document.removeEventListener('visibilitychange', wake);
                    el.removeEventListener('pointerdown', down);
                    el.removeEventListener('pointermove', move);
                    el.removeEventListener('pointerup', up);
                    el.removeEventListener('pointercancel', up);
                    owned.forEach((item) => item.dispose());
                    renderer.dispose();
                    renderer.forceContextLoss();
                    renderer.domElement.remove();
                },
            };

            draw();
            setReady(true);
            raf = requestAnimationFrame(tick);
        };

        const run = () => {
            start().catch(() => {
                if (!cancelled) {
                    setLive(false);
                }
            });
        };

        // Where it is not shown (the side panel of the sign-in pages on a phone) nothing is fetched or drawn.
        const seen = new IntersectionObserver(
            ([entry]) => {
                if (!entry.isIntersecting) {
                    return;
                }

                seen.disconnect();

                if (eager) {
                    run();
                } else if (typeof window.requestIdleCallback === 'function') {
                    idle = window.requestIdleCallback(run, { timeout: 1500 });
                } else {
                    timer = window.setTimeout(run, 200);
                }
            },
            { rootMargin: '200px' },
        );

        seen.observe(el);

        return () => {
            cancelled = true;
            seen.disconnect();

            if (idle) {
                window.cancelIdleCallback(idle);
            }

            window.clearTimeout(timer);
            handle.current?.dispose();
            handle.current = null;
            setReady(false);
        };
        // The scene is rebuilt only when the model, the artwork or the mode changes; colour and progress update in place.
    }, [
        model,
        artworkUrl,
        artworkSheet,
        patternedSleeves,
        mode,
        line,
        zoom,
        angle,
        eager,
    ]);

    return (
        <div
            ref={host}
            role="img"
            aria-label={label}
            className={cn('relative select-none', className)}
        >
            {!live && !poster && (
                <ButtonMark className="absolute inset-0 m-auto size-2/5 opacity-80" />
            )}
            {poster && !(posterOffColour && live) && (
                <img
                    src={poster}
                    alt=""
                    loading={eager ? 'eager' : 'lazy'}
                    draggable={false}
                    className={cn(
                        'absolute inset-0 h-full w-full object-contain transition-opacity duration-700',
                        ready && 'opacity-0',
                        posterClass,
                    )}
                />
            )}
        </div>
    );
}
