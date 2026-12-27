import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { Component, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { reportPreviewRenderer } from '@/lib/preview-renderer-report';
import CameraController from './CameraController';
import ShirtModel from './ShirtModel';
import type { PrintFit, PrintLayout } from './ShirtModel';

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
}: Props) {
    const [rotation] = useState(0);
    const [view, setView] = useState<'front' | 'back'>('front');

    return (
        <div className="relative mt-4 w-full rounded-lg border bg-slate-50/50">
            <div className="absolute top-4 right-4 z-10 flex gap-2">
                <button
                    onClick={() => setView('front')}
                    className="rounded-md border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-muted"
                >
                    Front
                </button>
                <button
                    onClick={() => setView('back')}
                    className="rounded-md border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-muted"
                >
                    Back
                </button>
            </div>

            <div className="h-[500px] w-full">
                <PreviewBoundary key={designUrl ?? 'plain'}>
                    <Canvas camera={{ position: [0, 0, 5.5], fov: 20 }}>
                        <PreviewRendererProbe label="shirt-viewer" />
                        <ambientLight intensity={1.5} />

                        <directionalLight position={[2, 5, 2]} intensity={2} />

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

                        <OrbitControls />

                        <CameraController view={view} />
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
