import { router } from '@inertiajs/react';
import { Loader2, PenTool } from 'lucide-react';
import { useState } from 'react';

import { pagesParam } from '@/lib/designer-upload';

interface OpenDesignerButtonProps {
    orderId?: string;
    designId?: string;
    designName?: string;
    /** Product GLB to preview in the designer's 3D view. */
    modelPath?: string | null;
    /** The drawn pages of an uploaded print file, for the designer to lay on the garment. */
    rasterUrls?: string[];
    /** The file those pages were drawn from: its name on the server, or `order` for the one on the order. */
    original?: string | null;
    /** Collar and placket colour chosen on the form. Used with `rasterUrls`. */
    trimColor?: string;
    /** Where the designer sends the customer after Save. The server keeps only local paths. */
    returnTo?: string;
    /** Opens the designer at Name & number, for the team list of this order line. */
    teamLine?: number;
    label?: string;
    variant?: 'primary' | 'outline';
    disabled?: boolean;
    /** Runs before the visit, for example to keep the unfinished form. A failure never blocks the visit. */
    onBeforeOpen?: () => void | Promise<void>;
}

const VARIANTS = {
    primary:
        'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 border border-transparent',
    outline:
        'bg-card text-foreground border border-border hover:border-ring hover:bg-muted hover:underline',
} as const;

export default function OpenDesignerButton({
    orderId,
    designId,
    designName = 'Untitled design',
    modelPath,
    rasterUrls = [],
    original,
    trimColor,
    returnTo,
    teamLine,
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
            name: designName,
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

        if (teamLine !== undefined) {
            params.set('part', 'kit');
            params.set('line', String(teamLine));
        }

        if (rasterUrls.length > 0) {
            params.set('raster', pagesParam(rasterUrls));

            if (original) {
                params.set('original', original);
            }

            if (trimColor) {
                params.set('trim', trimColor);
            }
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
            className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]}`}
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
