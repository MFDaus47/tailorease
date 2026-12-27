import { Canvas, useThree } from '@react-three/fiber';
import { Rotate3d } from 'lucide-react';
import {
    Component,
    useEffect,
    useImperativeHandle,
    useRef,
    useState,
} from 'react';
import type { ReactNode, RefObject } from 'react';
import type { PerspectiveCamera } from 'three';
import { reportPreviewRenderer } from '@/lib/preview-renderer-report';
import CameraController from '../apparel/CameraController';
import type { Facing } from '../apparel/CameraController';
import ShirtModel from '../apparel/ShirtModel';
import StudioLight from '../apparel/StudioLight';
import type { Lighting } from '../apparel/StudioLight';

/** Draws the shirt as it is turned now, at a size worth keeping, and gives back a JPEG address. */
export type TakePicture = () => string;

interface Studio3DLiveViewProps {
    color: string;
    designUrl: string | null;
    modelPath?: string | null;
    trimColor?: string;
    collarUrl?: string | null;
    /** Turn the shirt to this side when it changes. */
    view?: 'front' | 'back';
    /** Offer other lights to see the shirt in. */
    lighting?: boolean;
    takePicture?: RefObject<TakePicture | null>;
}

const LIGHTS: { id: Lighting; label: string }[] = [
    { id: 'city', label: 'Daylight' },
    { id: 'studio', label: 'Studio' },
    { id: 'sunset', label: 'Sunset' },
    { id: 'dawn', label: 'Dawn' },
];

const PICTURE = { width: 1200, height: 1400, ground: '#ece4d0' };

export default function Studio3DLiveView({
    color,
    designUrl,
    modelPath = null,
    trimColor = '#ffffff',
    collarUrl = null,
    view: wantedView,
    lighting = false,
    takePicture,
}: Studio3DLiveViewProps) {
    const [facing, setFacing] = useState<Facing>({
        side: wantedView ?? 'front',
    });
    const [light, setLight] = useState<Lighting>('city');
    const [failed, setFailed] = useState(false);

    // Turn the shirt when the part being edited asks for the other side.
    const [seenView, setSeenView] = useState(wantedView);

    if (wantedView !== seenView) {
        setSeenView(wantedView);

        if (wantedView) {
            setFacing({ side: wantedView });
        }
    }

    if (failed) {
        return (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-4 text-center">
                <p className="max-w-sm text-sm font-medium text-foreground">
                    This device can&rsquo;t show the shirt in 3D, so here are
                    its pieces laid flat.
                </p>
                {designUrl && (
                    <img
                        src={designUrl}
                        alt="The pieces of the shirt with the design on them"
                        className="min-h-0 max-w-full rounded-lg object-contain"
                    />
                )}
            </div>
        );
    }

    return (
        <div className="relative flex h-full w-full flex-col overflow-hidden rounded-xl border border-primary/20 bg-background/80 shadow-2xl">
            <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
                <div
                    className="flex rounded-lg border border-border bg-card/90 p-1 backdrop-blur-md"
                    role="group"
                    aria-label="Side of the shirt"
                >
                    {(
                        [
                            ['front', 'Front 3D'],
                            ['back', 'Back 3D'],
                        ] as const
                    ).map(([side, label]) => (
                        <button
                            key={side}
                            type="button"
                            aria-pressed={facing.side === side}
                            onClick={() => setFacing({ side })}
                            className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors pointer-coarse:min-h-9 ${
                                facing.side === side
                                    ? 'bg-primary text-primary-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {lighting && (
                    <select
                        aria-label="Light"
                        value={light}
                        onChange={(event) =>
                            setLight(event.target.value as Lighting)
                        }
                        className="cursor-pointer rounded-lg border border-border bg-card/90 px-2 py-1.5 text-xs font-medium text-foreground backdrop-blur-md outline-none hover:border-primary/40 pointer-coarse:min-h-11"
                    >
                        {LIGHTS.map(({ id, label }) => (
                            <option key={id} value={id}>
                                {label}
                            </option>
                        ))}
                    </select>
                )}
            </div>

            {/* min-h-0 lets the view shrink again when the choices under it grow, or the hem is cut off. */}
            <div className="min-h-0 w-full flex-1">
                <StudioBoundary onFail={() => setFailed(true)}>
                    <Canvas camera={{ position: [0, 0, 5.5], fov: 22 }}>
                        <StudioRendererProbe />
                        <StudioLight map={light} />
                        <ShirtModel
                            color={color}
                            rotation={0}
                            designUrl={designUrl}
                            modelPath={modelPath}
                            trimColor={trimColor}
                            collarUrl={collarUrl}
                            layout={designUrl ? 'sheet' : 'full'}
                            mapSleeves={Boolean(designUrl)}
                        />
                        <CameraController
                            facing={facing}
                            minDistance={2.2}
                            maxDistance={8}
                            minPolarAngle={Math.PI / 4}
                            maxPolarAngle={Math.PI / 1.7}
                        />
                        {takePicture && <PictureTaker into={takePicture} />}
                    </Canvas>
                </StudioBoundary>
            </div>

            <p className="pointer-events-none absolute bottom-3 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-border/80 bg-card/80 px-3 py-1 text-[11px] font-medium whitespace-nowrap text-muted-foreground shadow-md backdrop-blur-md">
                <Rotate3d size="1.2em" aria-hidden="true" />
                <span className="pointer-coarse:hidden">
                    Drag to turn, scroll to zoom
                </span>
                <span className="hidden pointer-coarse:inline">
                    Drag to turn, pinch to zoom
                </span>
            </p>
        </div>
    );
}

function PictureTaker({ into }: { into: RefObject<TakePicture | null> }) {
    const get = useThree((state) => state.get);
    const canvas = useRef<HTMLCanvasElement | null>(null);

    useImperativeHandle(
        into,
        () => () => {
            const { gl, scene, camera, size, viewport } = get();
            const lens = camera as PerspectiveCamera;
            const { width, height, ground } = PICTURE;
            const draw = (w: number, h: number, ratio: number) => {
                gl.setPixelRatio(ratio);
                gl.setSize(w, h, false);
                lens.aspect = w / h;
                lens.updateProjectionMatrix();
                gl.render(scene, lens);
            };

            draw(width, height, 1);

            const picture = (canvas.current ??=
                document.createElement('canvas'));
            const context = picture.getContext('2d');
            picture.width = width;
            picture.height = height;

            if (context) {
                context.fillStyle = ground;
                context.fillRect(0, 0, width, height);
                context.drawImage(gl.domElement, 0, 0, width, height);
            }

            draw(size.width, size.height, viewport.dpr);

            return picture.toDataURL('image/jpeg', 0.92);
        },
        [get],
    );

    return null;
}

function StudioRendererProbe() {
    const gl = useThree((state) => state.gl);
    const camera = useThree((state) => state.camera);
    const width = useThree((state) => state.size.width);
    const height = useThree((state) => state.size.height);

    useEffect(() => {
        reportPreviewRenderer(gl, camera, 'studio-3d');
    }, [gl, camera, width, height]);

    return null;
}

/** Without WebGL the 3D view cannot start. The studio still works on the flat pieces. */
class StudioBoundary extends Component<
    { children: ReactNode; onFail: () => void },
    { failed: boolean }
> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch() {
        this.props.onFail();
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}
