import { router } from '@inertiajs/react';
import { useEffect, useRef } from 'react';
import { leavesPage } from '@/lib/leave-guard';

/**
 * Asks before a link, a reload or closing the tab throws away work that is not saved yet.
 * Call the function it returns just before a visit that keeps the work itself, and that visit is let through.
 */
export function useLeaveWarning(unsaved: boolean, message: string): () => void {
    const allowed = useRef(false);

    useEffect(() => {
        if (!unsaved) {
            return;
        }

        const warn = (event: BeforeUnloadEvent) => {
            if (!allowed.current) {
                event.preventDefault();
            }
        };
        window.addEventListener('beforeunload', warn);
        const off = router.on('before', (event) => {
            if (
                !allowed.current &&
                leavesPage(event.detail.visit) &&
                !window.confirm(message)
            ) {
                event.preventDefault();
            }
        });

        return () => {
            window.removeEventListener('beforeunload', warn);
            off();
        };
    }, [unsaved, message]);

    return () => {
        allowed.current = true;
    };
}
