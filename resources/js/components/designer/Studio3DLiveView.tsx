import { OrbitControls, Environment } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { MousePointer2 } from 'lucide-react';
import { useEffect } from 'react';
import { Component, useState } from 'react';
import type { ReactNode } from 'react';
import { reportPreviewRenderer } from '@/lib/preview-renderer-report';
import type { ProductType } from '../../types/designer';
import CameraController from '../apparel/CameraController';
import ShirtModel from '../apparel/ShirtModel';

interface Studio3DLiveViewProps {
    color: string;
    designUrl: string | null;
    productType?: ProductType;
    modelPath?: string | null;
    trimColor?: string;
    collarUrl?: string | null;
    height?: string;
    className?: string;
    /** Turn the shirt to this side when it changes. */
    view?: 'front' | 'back';
    /** Leave out the title badge and the lighting menu. */
    calm?: boolean;
}

// Lighting maps are served from this site (public/hdri). The drei presets download them from a third-party host at run time.
const ENVIRONMENTS = {
    city: '/hdri/potsdamer_platz_1k.hdr',
    studio: '/hdri/studio_small_03_1k.hdr',
    sunset: '/hdri/venice_sunset_1k.hdr',
    dawn: '/hdri/kiara_1_dawn_1k.hdr',
} as const;

export default function Studio3DLiveView({
    color,
    designUrl,
    productType = 'tshirt',
    modelPath = null,
    trimColor = '#ffffff',
    collarUrl = null,
    height = '100%',
    className = '',
    view: wantedView,
    calm = false,
}: Studio3DLiveViewProps) {
    const [view, setView] = useState<'front' | 'back'>(wantedView ?? 'front');

    // Turn the shirt when the part being edited asks for the other side.
    const [seenView, setSeenView] = useState(wantedView);

    if (wantedView !== seenView) {
        setSeenView(wantedView);

        if (wantedView) {
            setView(wantedView);
        }
    }

    const [envPreset, setEnvPreset] = useState<
        'city' | 'studio' | 'sunset' | 'dawn'
    >('city');

    return (
        <div
            className={`studio-3d-container relative flex h-full w-full flex-col overflow-hidden rounded-xl border border-primary/20 bg-background/80 shadow-2xl ${className}`}
            style={{ height }}
        >
            {/* 3D Toolbar overlay */}
            <div className="pointer-events-none absolute top-3 right-3 left-3 z-10 flex items-center justify-between">
                <div
                    className={`pointer-events-auto hidden items-center gap-2 rounded-lg border border-border bg-card/90 px-3 py-1.5 shadow-lg backdrop-blur-md ${calm ? '' : 'sm:flex'}`}
                >
                    <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                    <span className="text-xs font-bold tracking-wide text-foreground uppercase">
                        Real-Time 3D Studio
                    </span>
                    <span className="rounded-full border border-primary/30 bg-primary/20 px-2 py-0.5 text-[10px] font-semibold text-brass">
                        {productType.toUpperCase()}
                    </span>
                </div>

                {/* View & Lighting controls */}
                <div className="pointer-events-auto ml-auto flex items-center gap-2">
                    <div className="flex rounded-lg border border-border bg-card/90 p-1 backdrop-blur-md">
                        <button
                            onClick={() => setView('front')}
                            className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-all ${
                                view === 'front'
                                    ? 'bg-primary text-primary-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            Front 3D
                        </button>
                        <button
                            onClick={() => setView('back')}
                            className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-all ${
                                view === 'back'
                                    ? 'bg-primary text-primary-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            Back 3D
                        </button>
                    </div>

                    {!calm && (
                        <select
                            value={envPreset}
                            onChange={(e: any) => setEnvPreset(e.target.value)}
                            className="cursor-pointer rounded-lg border border-border bg-card/90 px-2.5 py-1.5 text-xs font-medium text-foreground backdrop-blur-md outline-none hover:border-primary/40"
                        >
                            <option value="city">Studio City</option>
                            <option value="studio">Soft Studio</option>
                            <option value="sunset">Warm Sunset</option>
                            <option value="dawn">Cool Dawn</option>
                        </select>
                    )}
                </div>
            </div>

            {/* Three.js Canvas */}
            <div className="w-full flex-1">
                <StudioBoundary>
                    <Canvas camera={{ position: [0, 0, 5.5], fov: 22 }}>
                        <StudioRendererProbe />
                        <ambientLight intensity={1.6} />
                        <directionalLight
                            position={[2, 5, 3]}
                            intensity={2.2}
                            castShadow
                        />
                        <directionalLight
                            position={[-2, -3, -2]}
                            intensity={0.6}
                        />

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

                        <Environment files={ENVIRONMENTS[envPreset]} />
                        <OrbitControls
                            makeDefault
                            enableZoom
                            maxPolarAngle={Math.PI / 1.7}
                            minPolarAngle={Math.PI / 4}
                        />
                        <CameraController view={view} />
                    </Canvas>
                </StudioBoundary>
            </div>

            {/* Orbit hint footer */}
            <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card/80 px-3 py-1 text-[10px] font-medium whitespace-nowrap text-muted-foreground shadow-md backdrop-blur-md">
                    <MousePointer2 size="1em" aria-hidden="true" />
                    Click & drag to orbit | Scroll to zoom
                </span>
            </div>
        </div>
    );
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

class StudioBoundary extends Component<
    { children: ReactNode },
    { message: string | null }
> {
    state = { message: null as string | null };

    static getDerivedStateFromError(error: unknown) {
        const message =
            error instanceof Error ? error.message : 'The 3D preview failed.';

        return { message };
    }

    render() {
        if (this.state.message) {
            return (
                <p className="p-4 text-sm text-foreground">
                    {this.state.message}
                </p>
            );
        }

        return this.props.children;
    }
}
