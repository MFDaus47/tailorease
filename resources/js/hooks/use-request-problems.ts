import { router } from '@inertiajs/react';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { problemMessage } from '@/lib/request-problem';

/**
 * Says so when a tap goes nowhere: no internet, or a server that does not answer. Without this the button
 * just seems dead, or an empty window opens. The quiet refreshes in the background stay quiet.
 */
export function useRequestProblems(): void {
    useEffect(() => {
        let waiting = 0;

        const tell = (status: number | null) => {
            const message = problemMessage(status);

            if (message === null) {
                return;
            }

            if (waiting > 0) {
                toast.error(message, { id: 'request-problem' });
            }

            return false;
        };

        const stops = [
            router.on('start', ({ detail: { visit } }) => {
                waiting += visit.async || visit.prefetch ? 0 : 1;
            }),
            router.on('finish', ({ detail: { visit } }) => {
                waiting -= visit.async || visit.prefetch ? 0 : 1;
            }),
            router.on('networkError', () => tell(null)),
            router.on('httpException', ({ detail: { response } }) =>
                tell(response.status),
            ),
        ];

        return () => stops.forEach((stop) => stop());
    }, []);
}
