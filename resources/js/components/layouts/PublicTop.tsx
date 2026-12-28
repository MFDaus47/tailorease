import { usePage } from '@inertiajs/react';
import { BackLink } from '@/components/layouts/BackLink';
import { homePath } from '@/lib/home-path';

/** The top of a page that anyone can open: Back only. With nothing to go back to, it leads to the person's own main page. */
export function PublicTop({ fallback }: { fallback?: string }) {
    const { auth } = usePage().props;

    return (
        <div className="flex">
            <BackLink fallback={fallback ?? homePath(auth?.user?.role)} />
        </div>
    );
}
