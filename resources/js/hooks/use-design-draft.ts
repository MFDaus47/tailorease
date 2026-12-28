import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
    deleteDesignDraft,
    readDesignDraft,
    writeDesignDraft,
} from '@/lib/design-draft';
import type { DesignStep } from '@/lib/design-history';

/**
 * Stores the design in this browser while it has unsaved changes, and hands back the one that was left
 * here last time, if there is one.
 */
export function useDesignDraft(
    key: string,
    design: DesignStep,
    unsaved: boolean,
) {
    const [left, setLeft] = useState<DesignStep | null>(null);
    const latest = useRef<DesignStep | null>(null);

    useLayoutEffect(() => {
        latest.current = unsaved ? design : null;
    });

    useEffect(() => {
        let live = true;

        void readDesignDraft(key).then((draft) => {
            if (live) {
                setLeft(draft);
            }
        });

        return () => {
            live = false;
        };
    }, [key]);

    const { elements, shirtColor, partColors } = design;

    useEffect(() => {
        if (!unsaved) {
            return;
        }

        const timer = setTimeout(
            () =>
                void writeDesignDraft(key, {
                    elements,
                    shirtColor,
                    partColors,
                }),
            1000,
        );

        return () => clearTimeout(timer);
    }, [key, unsaved, elements, shirtColor, partColors]);

    // The last second of work: Back, a closed tab, or a phone that puts the page away.
    useEffect(() => {
        const keep = () => {
            if (latest.current) {
                void writeDesignDraft(key, latest.current);
            }
        };
        window.addEventListener('pagehide', keep);

        return () => {
            window.removeEventListener('pagehide', keep);
            keep();
        };
    }, [key]);

    return {
        left,
        /** The person has answered, so stop offering it. */
        dismiss: () => setLeft(null),
        /** The design is saved, or not wanted: nothing to bring back any more. */
        forget: () => {
            latest.current = null;
            setLeft(null);
            void deleteDesignDraft(key);
        },
    };
}
