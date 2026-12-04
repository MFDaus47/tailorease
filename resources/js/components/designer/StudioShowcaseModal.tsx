import Studio3DLiveView from './Studio3DLiveView';

interface StudioShowcaseModalProps {
    campaignName: string;
    shirtColor: string;
    designUrl: string | null;
    productType: string;
    modelPath?: string | null;
    collarUrl?: string | null;
    onClose: () => void;
    onDownload: (format: 'png' | 'jpeg') => void;
}

export default function StudioShowcaseModal({
    campaignName,
    shirtColor,
    designUrl,
    productType,
    modelPath = null,
    collarUrl = null,
    onClose,
    onDownload,
}: StudioShowcaseModalProps) {
    return (
        <div className="animate-fadeIn fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
            <div className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/40 px-6 py-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-extrabold tracking-widest text-indigo-400 uppercase">
                                Studio Showcase Package
                            </span>
                            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                                PRO RENDER
                            </span>
                        </div>
                        <h2 className="mt-0.5 text-lg font-bold text-slate-100">
                            {campaignName}
                        </h2>
                    </div>
                    <button
                        onClick={onClose}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-400 transition-colors hover:bg-slate-700 hover:text-slate-200"
                    >
                        ✕
                    </button>
                </div>

                {/* Content Showcase Body */}
                <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 md:grid-cols-2">
                    {/* Left: Interactive 3D Orbit Model */}
                    <div className="flex flex-col gap-2">
                        <span className="text-xs font-bold text-slate-300">
                            Interactive 3D Render
                        </span>
                        <div className="h-[360px] overflow-hidden rounded-xl border border-slate-800">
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
                    <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800/80 bg-slate-950/50 p-5">
                        <div>
                            <span className="mb-3 block text-xs font-bold text-slate-300">
                                Garment Specifications
                            </span>
                            <div className="space-y-2.5 text-xs">
                                <div className="flex justify-between border-b border-slate-800 py-1.5 text-slate-400">
                                    <span>Product Model</span>
                                    <span className="font-bold text-slate-200 uppercase">
                                        {productType}
                                    </span>
                                </div>
                                <div className="flex justify-between border-b border-slate-800 py-1.5 text-slate-400">
                                    <span>Base Color</span>
                                    <div className="flex items-center gap-2">
                                        <span
                                            className="h-3.5 w-3.5 rounded-full border border-slate-700"
                                            style={{ background: shirtColor }}
                                        />
                                        <span className="font-mono text-slate-200 uppercase">
                                            {shirtColor}
                                        </span>
                                    </div>
                                </div>
                                <div className="flex justify-between border-b border-slate-800 py-1.5 text-slate-400">
                                    <span>Print Quality</span>
                                    <span className="font-bold text-emerald-400">
                                        300 DPI Vector Studio
                                    </span>
                                </div>
                                <div className="flex justify-between border-b border-slate-800 py-1.5 text-slate-400">
                                    <span>Printing Technique</span>
                                    <span className="font-bold text-indigo-300">
                                        Direct-to-Garment (DTG)
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Design Art Thumbnail */}
                        {designUrl && (
                            <div className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-900/90 p-3">
                                <img
                                    src={designUrl}
                                    alt="Design artwork"
                                    className="h-16 w-16 rounded border border-slate-800 bg-slate-950 object-contain"
                                />
                                <div className="min-w-0 flex-1">
                                    <span className="block truncate text-xs font-bold text-slate-200">
                                        Flat Print Texture
                                    </span>
                                    <span className="mt-0.5 block text-[10px] text-slate-400">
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
                                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-indigo-600/30 transition-all hover:bg-indigo-500"
                            >
                                <span>📥</span> Download High-Res PNG
                            </button>
                            <button
                                onClick={() => onDownload('jpeg')}
                                className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200 transition-all hover:bg-slate-700"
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
