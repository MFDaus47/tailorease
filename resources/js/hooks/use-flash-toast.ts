import { router } from '@inertiajs/react';
import { useEffect } from 'react';
import { toast } from 'sonner';
import type { FlashToast } from '@/types/ui';

export function useFlashToast(): void {
    useEffect(() => {
        const offFlash = router.on('flash', (event) => {
            const flash = (event as CustomEvent).detail?.flash;
            const data = flash?.toast as FlashToast | undefined;

            if (!data) {
                return;
            }

            toast[data.type](data.message);
        });

        // Plain ->with('success', ...) flashes arrive as a shared prop on the page that follows the redirect.
        const offSuccess = router.on('success', (event) => {
            const message = (event as CustomEvent).detail?.page?.props
                ?.successMessage;

            if (typeof message === 'string' && message !== '') {
                toast.success(message);
            }
        });

        return () => {
            offFlash();
            offSuccess();
        };
    }, []);
}
