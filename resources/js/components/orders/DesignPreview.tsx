import { Box, Download } from 'lucide-react';
import { useRef, useState } from 'react';
import ShirtPreview from '@/components/apparel/ShirtPreview';
import { GarmentShot } from '@/components/atelier/GarmentShot';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { gsap, motionReduced, useGSAP } from '@/lib/gsap';
import { fileNameFromPath, isImagePreview } from '@/lib/order-label';
import { cn } from '@/lib/utils';

export type Mockup = {
    color: string;
    /** True for a design made in the studio, whose picture is a print sheet rather than one flat image. */
    sheet: boolean;
    /** True when a background pattern is printed on the sleeves. */
    patternedSleeves?: boolean;
    modelPath?: string | null;
};

type DesignFileLink = {
    href: string;
    label: string;
};

export type DesignFileGroup = {
    title: string;
    files: DesignFileLink[];
};

type DesignFiles = {
    designId?: string | null;
    designPrint?: string | null;
    designFront?: string | null;
    designBack?: string | null;
    designVector?: string | null;
    designLayout?: string | null;
    designPanels?: Array<{ id: string; label: string; path: string }> | null;
};

/** `aiHref` is the tailor's .ai download; leave it out for customers. */
export function designFileGroups(
    order: DesignFiles,
    aiHref?: string | null,
): DesignFileGroup[] {
    const panels = order.designPanels ?? [];
    const layoutHref = order.designLayout || order.designPrint || null;
    const layoutFiles = [
        layoutHref ? { href: layoutHref, label: 'Layout SVG' } : null,
        ...panels.map((panel) => ({ href: panel.path, label: panel.label })),
        panels.length === 0 && order.designFront
            ? { href: order.designFront, label: 'Front piece' }
            : null,
        panels.length === 0 && order.designBack
            ? { href: order.designBack, label: 'Back piece' }
            : null,
    ].filter(
        (file): file is DesignFileLink => file !== null && file.href !== '',
    );

    const unique = layoutFiles.filter(
        (file, index) =>
            layoutFiles.findIndex((other) => other.href === file.href) ===
            index,
    );
    const groups: DesignFileGroup[] = [];

    if (aiHref && layoutHref) {
        groups.push({
            title: 'Print file',
            files: [{ href: aiHref, label: 'Download .ai (Illustrator)' }],
        });
    }

    if (order.designVector) {
        groups.push({
            // A studio design is printed from its layout, which already has this file's art in it.
            title: order.designId
                ? 'Customer’s original file'
                : 'Authoritative production file',
            files: [{ href: order.designVector, label: 'Uploaded vector' }],
        });
    }

    if (unique.length > 0) {
        groups.push({
            title: order.designVector
                ? 'TailorEase layout'
                : 'Production layout',
            files: unique,
        });
    }

    return groups;
}

/**
 * The picture saved with a studio design is a print sheet: front and back on the top row, sleeves below, each
 * squeezed into a square. This shows the front and the back in the shape they are cut in.
 */
function FrontAndBack({
    src,
    label,
    className,
}: {
    src: string;
    label: string;
    className?: string;
}) {
    return (
        <span className={cn('mx-auto grid grid-cols-2 gap-3', className)}>
            {['Front', 'Back'].map((side, index) => (
                <span
                    key={side}
                    className="text-center text-xs text-muted-foreground"
                >
                    <span
                        role="img"
                        aria-label={`${label}, ${side.toLowerCase()}`}
                        className="mb-1 block aspect-[3/4] rounded border border-border bg-[length:200%_200%]"
                        style={{
                            backgroundImage: `url("${src}")`,
                            backgroundPosition: index === 0 ? '0 0' : '100% 0',
                        }}
                    />
                    {side}
                </span>
            ))}
        </span>
    );
}

export default function DesignPreview({
    src,
    label = 'Design',
    files = [],
    groups = [],
    mockup,
    sheet = mockup?.sheet ?? false,
}: {
    src?: string | null;
    label?: string;
    files?: DesignFileLink[];
    groups?: DesignFileGroup[];
    /** When given, the picture is a 3D garment still and the link under it opens a shirt you can turn. */
    mockup?: Mockup;
    /** True when the picture is a studio design's print sheet. */
    sheet?: boolean;
}) {
    const [open, setOpen] = useState(false);
    const [show3d, setShow3d] = useState(false);
    const frame = useRef<HTMLDivElement>(null);
    const image = isImagePreview(src);
    const sections =
        groups.length > 0
            ? groups
            : files.length > 0
              ? [{ title: 'Files', files }]
              : [];

    const fileName = fileNameFromPath(src);

    useGSAP(
        () => {
            if (!open || !frame.current || motionReduced()) {
                return;
            }

            gsap.from(frame.current, {
                scale: 0.96,
                opacity: 0,
                duration: 0.25,
                ease: 'power2.out',
            });
        },
        { dependencies: [open], scope: frame, revertOnUpdate: true },
    );

    if (!src) {
        return null;
    }

    return (
        <div className="space-y-2">
            {mockup && image ? (
                <button
                    type="button"
                    onClick={() => setShow3d(true)}
                    className="block w-full text-left"
                >
                    <GarmentShot
                        modelPath={mockup.modelPath}
                        product={label}
                        colour={mockup.color}
                        designUrl={src}
                        sheet={mockup.sheet}
                        patternedSleeves={mockup.patternedSleeves}
                        label={label}
                        className="rounded border border-border"
                    />
                </button>
            ) : image ? (
                <button
                    type="button"
                    onClick={() => setOpen(true)}
                    className="block w-full text-left"
                >
                    {sheet ? (
                        <FrontAndBack
                            src={src}
                            label={label}
                            className="max-w-64"
                        />
                    ) : (
                        <img
                            src={src}
                            alt={label}
                            className="max-h-40 w-full rounded border border-border bg-card object-contain"
                        />
                    )}
                </button>
            ) : (
                <div className="rounded border border-border bg-muted px-3 py-2">
                    <p className="truncate text-xs font-medium text-foreground">
                        {fileName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        This file does not preview as an image.
                    </p>
                </div>
            )}
            {mockup ? (
                <button
                    type="button"
                    onClick={() => setShow3d(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                >
                    <Box size={13} /> View 3D mockup
                </button>
            ) : (
                <a
                    href={src}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                >
                    <Download size={13} /> Open preview picture
                </a>
            )}
            {sections.map((group) => (
                <div key={group.title} className="space-y-1">
                    <p className="text-xs font-medium text-foreground">
                        {group.title}
                    </p>
                    {group.files.map((file) => (
                        <a
                            key={`${group.title}-${file.href}`}
                            href={file.href}
                            download
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                        >
                            <Download size={13} /> {file.label}
                        </a>
                    ))}
                </div>
            ))}
            {mockup && (
                <Dialog open={show3d} onOpenChange={setShow3d}>
                    <DialogContent className="sm:max-w-3xl">
                        <DialogHeader>
                            <DialogTitle>3D mockup</DialogTitle>
                            <DialogDescription>
                                {label}. Drag to turn it. Collar and trim are
                                shown plain white.
                            </DialogDescription>
                        </DialogHeader>
                        {show3d && (
                            <ShirtPreview
                                color={mockup.color}
                                designUrl={src}
                                modelPath={mockup.modelPath}
                                layout={mockup.sheet ? 'sheet' : 'full'}
                                mapSleeves={mockup.sheet}
                                repeatSleeves={mockup.patternedSleeves}
                                zoom
                            />
                        )}
                    </DialogContent>
                </Dialog>
            )}
            {image && !mockup && (
                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogContent className="sm:max-w-4xl">
                        <DialogHeader>
                            <DialogTitle>{label}</DialogTitle>
                            <DialogDescription>{fileName}</DialogDescription>
                        </DialogHeader>
                        <div
                            ref={frame}
                            className={cn(
                                'overflow-hidden rounded',
                                !sheet && 'border border-border bg-card',
                            )}
                        >
                            {sheet ? (
                                <FrontAndBack
                                    src={src}
                                    label={label}
                                    className="max-w-[min(100%,95vh)]"
                                />
                            ) : (
                                <img
                                    src={src}
                                    alt={label}
                                    className="max-h-[70vh] w-full object-contain"
                                />
                            )}
                        </div>
                        <a
                            href={src}
                            download
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary"
                        >
                            <Download size={14} />{' '}
                            {sheet ? 'Download the print sheet' : 'Download'}
                        </a>
                    </DialogContent>
                </Dialog>
            )}
        </div>
    );
}
