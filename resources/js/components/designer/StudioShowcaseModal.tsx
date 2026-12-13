import { Download } from 'lucide-react';
import Studio3DLiveView from './Studio3DLiveView';

interface StudioShowcaseModalProps {
    designName: string;
    shirtColor: string;
    designUrl: string | null;
    productType: string;
    modelPath?: string | null;
    collarUrl?: string | null;
    onClose: () => void;
    onDownload: (format: 'png' | 'jpeg') => void;
}

export default function StudioShowcaseModal({
    designName,
    shirtColor,
    designUrl,
    productType,
    modelPath = null,
    collarUrl = null,
    onClose,
    onDownload,
}: StudioShowcaseModalProps) {
    return (
        <div className="animate-fadeIn fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-md">
            <div className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-border bg-background/40 px-6 py-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-extrabold tracking-widest text-brass uppercase">
                                Studio Showcase Package
                            </span>
                            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                                PRO RENDER
                            </span>
                        </div>
                        <h2 className="mt-0.5 text-lg font-bold text-foreground">
                            {designName}
                        </h2>
                    </div>
                    <button
                        onClick={onClose}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                        ✕
                    </button>
                </div>

                {/* Content Showcase Body */}
                <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 md:grid-cols-2">
                    {/* Left: Interactive 3D Orbit Model */}
                    <div className="flex flex-col gap-2">
                        <span className="text-xs font-bold text-foreground">
                            Interactive 3D Render
                        </span>
                        <div className="h-[360px] overflow-hidden rounded-xl border border-border">
                            <Studio3DLiveView
                                color={shirtColor}
                                designUrl={designUrl}
                                productType={productType as any}
                                modelPath={modelPath}
                                collarUrl={collarUrl}
                                trimColor={shirtColor}
                            />
                        </div>
                    </div>

                    {/* Right: Product Details & Flat Art Card */}
                    <div className="flex flex-col justify-between gap-4 rounded-xl border border-border/80 bg-background/50 p-5">
                        <div>
                            <span className="mb-3 block text-xs font-bold text-foreground">
                                Garment Specifications
                            </span>
                            <div className="space-y-2.5 text-xs">
                                <div className="flex justify-between border-b border-border py-1.5 text-muted-foreground">
                                    <span>Product Model</span>
                                    <span className="font-bold text-foreground uppercase">
                                        {productType}
                                    </span>
                                </div>
                                <div className="flex justify-between border-b border-border py-1.5 text-muted-foreground">
                                    <span>Base Color</span>
                                    <div className="flex items-center gap-2">
                                        <span
                                            className="h-3.5 w-3.5 rounded-full border border-border"
                                            style={{ background: shirtColor }}
                                        />
                                        <span className="font-mono text-foreground uppercase">
                                            {shirtColor}
                                        </span>
                                    </div>
                                </div>
                                <div className="flex justify-between border-b border-border py-1.5 text-muted-foreground">
                                    <span>Print Quality</span>
                                    <span className="font-bold text-emerald-400">
                                        300 DPI Vector Studio
                                    </span>
                                </div>
                                <div className="flex justify-between border-b border-border py-1.5 text-muted-foreground">
                                    <span>Printing Technique</span>
                                    <span className="font-bold text-brass">
                                        Direct-to-Garment (DTG)
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Design Art Thumbnail */}
                        {designUrl && (
                            <div className="flex items-center gap-3 rounded-lg border border-border bg-card/90 p-3">
                                <img
                                    src={designUrl}
                                    alt="Design artwork"
                                    className="h-16 w-16 rounded border border-border bg-background object-contain"
                                />
                                <div className="min-w-0 flex-1">
                                    <span className="block truncate text-xs font-bold text-foreground">
                                        Flat Print Texture
                                    </span>
                                    <span className="mt-0.5 block text-[10px] text-muted-foreground">
                                        High-resolution flattened artwork ready
                                        for production print beds.
                                    </span>
                                </div>
                            </div>
                        )}

                        {/* Download Buttons */}
                        <div className="flex gap-3 pt-2">
                            <button
                                onClick={() => onDownload('png')}
                                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow-lg shadow-primary/30 transition-all hover:bg-primary"
                            >
                                <span>
                                    <Download size="1em" aria-hidden="true" />
                                </span>{' '}
                                Download High-Res PNG
                            </button>
                            <button
                                onClick={() => onDownload('jpeg')}
                                className="rounded-xl border border-border bg-muted px-4 py-2.5 text-xs font-bold text-foreground transition-all hover:bg-muted"
                            >
                                JPEG
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
