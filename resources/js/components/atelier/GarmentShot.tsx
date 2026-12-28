import { useEffect, useRef, useState } from 'react';
import { ButtonMark } from '@/components/atelier/ButtonMark';
import { garmentFor } from '@/lib/garments';
import { cn } from '@/lib/utils';

/**
 * A still of the order's garment in 3D. The flat print file is never shown here: the artwork is mapped
 * onto the shirt, then a picture is taken. Until that picture is ready, the product poster stands in.
 */
export function GarmentShot({
    modelPath,
    product,
    colour,
    designUrl,
    sheet = false,
    patternedSleeves = false,
    label,
    className,
}: {
    modelPath?: string | null;
    product: string;
    colour: string;
    designUrl?: string | null;
    sheet?: boolean;
    /** True when a background pattern is printed on the sleeves. */
    patternedSleeves?: boolean;
    label: string;
    className?: string;
}) {
    const garment = garmentFor(modelPath, product);
    const host = useRef<HTMLDivElement>(null);
    const [shot, setShot] = useState<string | null>(null);
    const [visible, setVisible] = useState(false);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        const el = host.current;

        if (!el) {
            return;
        }

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry?.isIntersecting) {
                    setVisible(true);
                    observer.disconnect();
                }
            },
            { rootMargin: '120px' },
        );

        observer.observe(el);

        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (!visible) {
            return;
        }

        let cancelled = false;

        void import('@/lib/garment-shot')
            .then(({ garmentShot }) =>
                garmentShot({
                    modelPath: garment.model,
                    colour,
                    designUrl,
                    sheet,
                    patternedSleeves,
                }),
            )
            .then((url) => {
                if (!cancelled) {
                    setShot(url);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setFailed(true);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [visible, garment.model, colour, designUrl, sheet, patternedSleeves]);

    const src = shot ?? garment.poster;
    // The poster is a plain shirt, so while the still is being drawn it is greyed out: it must not
    // read as this order's shirt.
    const drawing = !shot && !failed;
    // A studio backdrop in the shirt type's colour: light behind the garments so even a shirt of the
    // same colour stands out, deeper towards the edges.
    const backdrop = {
        background: `radial-gradient(ellipse 80% 75% at 50% 42%, color-mix(in srgb, ${garment.colour} 30%, white), color-mix(in srgb, ${garment.colour} 92%, black) 100%)`,
    };

    return (
        <div
            ref={host}
            style={backdrop}
            className={cn(
                'relative flex h-[240px] items-center justify-center overflow-hidden p-3',
                className,
            )}
        >
            <span
                aria-hidden
                className="pointer-events-none absolute inset-2 border border-dashed border-white/40"
            />
            {src ? (
                <img
                    src={src}
                    alt={label}
                    draggable={false}
                    className={cn(
                        'relative h-full w-full object-contain drop-shadow-[0_10px_8px_rgba(0,0,0,0.35)]',
                        !shot &&
                            (drawing || designUrl) &&
                            'opacity-40 grayscale',
                        drawing && 'motion-safe:animate-pulse',
                    )}
                />
            ) : garment.model ? null : (
                // No 3D model, so there is nothing to take a picture of. The shop's mark, not an empty box.
                <ButtonMark className="relative size-20" />
            )}
        </div>
    );
}
