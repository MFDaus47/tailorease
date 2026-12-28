import { Camera, Download } from 'lucide-react';
import { useRef } from 'react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { PATTERNS } from '../../lib/backgrounds/recipe';
import type { GarmentTemplate } from '../../lib/garment-template';
import type { PartColors } from '../../lib/part-colors';
import { clothName, partsFor } from '../../lib/studio-parts';
import type { DesignElement } from '../../types/designer';
import Studio3DLiveView from './Studio3DLiveView';
import type { TakePicture } from './Studio3DLiveView';

interface StudioShowcaseModalProps {
    designName: string;
    elements: DesignElement[];
    template: GarmentTemplate | null;
    shirtColor: string;
    partColors: PartColors;
    designUrl: string | null;
    modelPath?: string | null;
    collarUrl?: string | null;
    onClose: () => void;
    /** Downloads the flat sheet the 3D view wears. */
    onDownloadSheet: () => void;
}

const KINDS: [DesignElement['type'][], string, string][] = [
    [['text'], 'piece of text', 'pieces of text'],
    [['image'], 'picture', 'pictures'],
    [['sticker'], 'sticker', 'stickers'],
    [['shape', 'line'], 'shape', 'shapes'],
];

/** "2 pieces of text, 1 sticker", from what is really on the shirt. */
function artworkOn(elements: DesignElement[]): string {
    const shown = elements.filter((element) => element.visible);
    const counted = KINDS.flatMap(([types, one, many]) => {
        const count = shown.filter((element) =>
            types.includes(element.type),
        ).length;

        return count > 0 ? [`${count} ${count === 1 ? one : many}`] : [];
    });

    return counted.join(', ') || 'None yet';
}

/** The finished shirt on its own, large, with a picture of it to keep or send to the team. */
export default function StudioShowcaseModal({
    designName,
    elements,
    template,
    shirtColor,
    partColors,
    designUrl,
    modelPath = null,
    collarUrl = null,
    onClose,
    onDownloadSheet,
}: StudioShowcaseModalProps) {
    const takePicture = useRef<TakePicture>(null);
    const background = elements.find(
        (element) => element.type === 'background' && element.visible,
    );
    const pattern = PATTERNS.find(
        (item) =>
            background?.type === 'background' && item.id === background.pattern,
    );

    const savePicture = () => {
        const href = takePicture.current?.();

        if (!href) {
            return;
        }

        const anchor = document.createElement('a');
        anchor.href = href;
        anchor.download = `${designName.replace(/[^\w-]+/g, '-') || 'shirt'}.jpg`;
        anchor.click();
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>{designName}</DialogTitle>
                    <DialogDescription>
                        Turn the shirt the way you like it, then save a picture
                        to send to your team.
                    </DialogDescription>
                </DialogHeader>

                <div className="grid gap-5 md:grid-cols-[3fr_2fr]">
                    <div className="h-[48dvh] min-h-72">
                        <Studio3DLiveView
                            lighting
                            color={shirtColor}
                            designUrl={designUrl}
                            modelPath={modelPath}
                            collarUrl={collarUrl}
                            trimColor={partColors.collar ?? shirtColor}
                            takePicture={takePicture}
                        />
                    </div>

                    <div className="flex flex-col gap-5">
                        <div className="flex flex-col gap-2">
                            <Button
                                type="button"
                                onClick={savePicture}
                                className="h-11 font-semibold"
                            >
                                <Camera aria-hidden="true" />
                                Save this picture
                            </Button>
                            <button
                                type="button"
                                onClick={onDownloadSheet}
                                className="btn-secondary"
                            >
                                <Download size={16} aria-hidden="true" />
                                Download the flat sheet
                            </button>
                        </div>

                        <dl className="divide-y divide-border border-y border-border text-sm">
                            {partsFor(template).map((part) => {
                                if (part.kind !== 'colour') {
                                    return null;
                                }

                                const own =
                                    part.part === 'body'
                                        ? shirtColor
                                        : partColors[part.part];
                                const worn = own ?? shirtColor;

                                return (
                                    <Fact key={part.id} label={part.label}>
                                        <span
                                            aria-hidden="true"
                                            className="h-4 w-4 shrink-0 rounded-full border border-foreground/30"
                                            style={{ background: worn }}
                                        />
                                        {own
                                            ? clothName(worn)
                                            : 'Same as the body'}
                                    </Fact>
                                );
                            })}
                            <Fact label="Background">
                                {pattern?.label ?? 'None'}
                            </Fact>
                            <Fact label="Artwork">{artworkOn(elements)}</Fact>
                        </dl>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex items-center justify-between gap-4 py-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="flex items-center gap-2 text-right font-semibold text-foreground">
                {children}
            </dd>
        </div>
    );
}
