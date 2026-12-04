import { router } from '@inertiajs/react';
import { Loader2, PenTool } from 'lucide-react';
import { useState } from 'react';

interface OpenDesignerButtonProps {
    orderId?: string;
    designId?: string;
    campaignName?: string;
    /** Product GLB to preview in the designer's 3D view. */
    modelPath?: string | null;
    rasterUrl?: string | null;
    /** Where the designer sends the customer after Save. The server keeps only local paths. */
    returnTo?: string;
    label?: string;
    variant?: 'primary' | 'outline';
    disabled?: boolean;
    /** Runs before the visit, for example to keep the unfinished form. A failure never blocks the visit. */
    onBeforeOpen?: () => void | Promise<void>;
}

const VARIANTS = {
    primary:
        'bg-primary text-primary-foreground shadow-sm hover:bg-indigo-700 border border-transparent',
    outline:
        'bg-card text-foreground border border-border hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700',
} as const;

export default function OpenDesignerButton({
    orderId,
    designId,
    campaignName = 'Campaign',
    modelPath,
    rasterUrl,
    returnTo,
    label,
    variant = 'primary',
    disabled = false,
    onBeforeOpen,
}: OpenDesignerButtonProps) {
    const [opening, setOpening] = useState(false);

    const handleOpenDesigner = async () => {
        if (opening || disabled) {
            return;
        }

        setOpening(true);

        try {
            await onBeforeOpen?.();
        } catch {
            // The draft is a convenience. Opening the designer matters more.
        }

        const params = new URLSearchParams({
            campaign: campaignName,
            return:
                returnTo ?? window.location.pathname + window.location.search,
        });

        if (orderId) {
            params.set('order', orderId);
        }

        if (designId) {
            params.set('design', designId);
        }

        if (modelPath) {
            params.set('model', modelPath);
        }

        if (rasterUrl && rasterUrl.startsWith('/')) {
            params.set('raster', rasterUrl);
        }

        router.visit(`/designer?${params.toString()}`, {
            onError: () => setOpening(false),
            onCancel: () => setOpening(false),
        });
    };

    return (
        <button
            type="button"
            onClick={handleOpenDesigner}
            disabled={disabled || opening}
            className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]}`}
        >
            {opening ? (
                <Loader2
                    size={16}
                    className="animate-spin"
                    aria-hidden="true"
                />
            ) : (
                <PenTool size={16} aria-hidden="true" />
            )}
            {opening
                ? 'Opening designer…'
                : (label ?? (designId ? 'Edit design' : 'Open designer'))}
        </button>
    );
}
