import { Canvas, useThree } from '@react-three/fiber';
import { Component, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { reportPreviewRenderer } from '@/lib/preview-renderer-report';
import type { PrintLayout } from '@/lib/print-atlas';
import { canDraw3d } from '@/lib/webgl';
import CameraController from './CameraController';
import type { Facing } from './CameraController';
import FlatShirt from './FlatShirt';
import ShirtModel from './ShirtModel';
import type { PrintFit } from './ShirtModel';
import StudioLight from './StudioLight';

interface Props {
    color: string;
    designUrl: string | null;
    modelPath?: string | null;
    trimColor?: string;
    layout?: PrintLayout;
    fit?: PrintFit;
    collarUrl?: string | null;
    sleeveTint?: { left: string; right: string } | null;
    mapSleeves?: boolean;
    repeatSleeves?: boolean;
    regionPreview?: boolean;
    /** Let the wheel and a pinch zoom, for looking closely at a print. The wheel then no longer scrolls the page. */
    zoom?: boolean;
    /** The side to turn to, such as the back while player names are shown. The buttons still turn it by hand. */
    side?: Facing['side'];
}

export default function ShirtViewer({
    color,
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
    zoom = false,
    side: asked = 'front',
}: Props) {
    const [rotation] = useState(0);
    const [facing, setFacing] = useState<Facing>({ side: asked });
    const [lastAsked, setLastAsked] = useState(asked);

    if (asked !== lastAsked) {
        setLastAsked(asked);
        setFacing({ side: asked });
    }

    if (!canDraw3d()) {
        return (
            <div className="mt-4 w-full rounded-lg border bg-slate-50/50">
                <FlatShirt designUrl={designUrl} />
            </div>
        );
    }

    return (
        <div className="relative mt-4 w-full rounded-lg border bg-slate-50/50">
            {/* On a phone the shirt fills the width, so the buttons go to the corners beside its neck. */}
            <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex justify-between gap-2 sm:justify-end">
                {(['front', 'back'] as const).map((side) => (
                    <button
                        key={side}
                        type="button"
                        aria-pressed={facing.side === side}
                        onClick={() => setFacing({ side })}
                        className="pointer-events-auto min-h-9 rounded-md border border-border bg-card px-3 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-muted pointer-coarse:min-h-11"
                    >
                        {side === 'front' ? 'Front' : 'Back'}
                    </button>
                ))}
            </div>

            {/* A finger that moves up or down scrolls the page; sideways turns the shirt. */}
            <div className="h-[500px] w-full **:touch-pan-y!">
                <PreviewBoundary key={designUrl ?? 'plain'}>
                    <Canvas camera={{ position: [0, 0, 5.5], fov: 20 }}>
                        <PreviewRendererProbe label="shirt-viewer" />
                        <StudioLight />
                        <ShirtModel
                            color={color}
                            rotation={rotation}
                            designUrl={designUrl}
                            modelPath={modelPath}
                            trimColor={trimColor}
                            layout={layout}
                            fit={fit}
                            collarUrl={collarUrl}
                            sleeveTint={sleeveTint}
                            mapSleeves={mapSleeves}
                            repeatSleeves={repeatSleeves}
                            regionPreview={regionPreview}
                        />

                        <CameraController
                            facing={facing}
                            enableZoom={zoom}
                            enablePan={zoom}
                        />
                    </Canvas>
                </PreviewBoundary>
            </div>
        </div>
    );
}

function PreviewRendererProbe({ label }: { label: string }) {
    const gl = useThree((state) => state.gl);
    const camera = useThree((state) => state.camera);
    const width = useThree((state) => state.size.width);
    const height = useThree((state) => state.size.height);

    useEffect(() => {
        reportPreviewRenderer(gl, camera, label);
    }, [gl, camera, width, height, label]);

    return null;
}

class PreviewBoundary extends Component<
    { children: ReactNode },
    { failed: boolean }
> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        if (this.state.failed) {
            return (
                <p className="p-4 text-sm text-muted-foreground">
                    The shirt preview could not draw this file.
                </p>
            );
        }

        return this.props.children;
    }
}
