import { useEffect, useState } from 'react';
import FlatShirt from '@/components/apparel/FlatShirt';
import ShirtPreview, { GettingReady } from '@/components/apparel/ShirtPreview';
import type { Mockup } from './DesignPreview';

type Print = { url: string | null; sheet: boolean };

/**
 * An order's shirt, to turn around. An uploaded print file shows the flat pieces next to each other, so it is laid out
 * for the garment first, as in the still that opens this. Put on the model as it is, the pieces land in the wrong places.
 */
export default function MockupShirt({
    designUrl,
    mockup,
}: {
    designUrl: string;
    mockup: Mockup;
}) {
    const { color, modelPath, sheet, patternedSleeves } = mockup;
    const [print, setPrint] = useState<Print | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;

        // This code brings the 3D library along, so it is fetched when the window opens and not with the page.
        void import('@/lib/garment-artwork')
            .then(({ textureFor }) =>
                textureFor({ modelPath, sheet }, designUrl),
            )
            .then((ready) => {
                if (!cancelled) {
                    setPrint(ready);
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
    }, [designUrl, modelPath, sheet]);

    if (failed) {
        return <FlatShirt designUrl={designUrl} />;
    }

    if (!print) {
        return <GettingReady />;
    }

    return (
        <ShirtPreview
            color={color}
            designUrl={print.url}
            modelPath={modelPath}
            layout={print.sheet ? 'sheet' : 'full'}
            mapSleeves={print.sheet}
            repeatSleeves={patternedSleeves}
            zoom
        />
    );
}
