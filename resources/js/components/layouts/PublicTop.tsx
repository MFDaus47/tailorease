import { Link, usePage } from '@inertiajs/react';
import AppLogoIcon from '@/components/app-logo-icon';
import { BackLink } from '@/components/layouts/BackLink';
import { homePath } from '@/lib/home-path';

/** The top of a page that anyone can open: Back, and the logo, which leads to the person's own main page. */
export function PublicTop({ fallback }: { fallback?: string }) {
    const { auth, name } = usePage().props;
    const home = homePath(auth?.user?.role);

    return (
        <div className="flex items-center gap-4">
            <BackLink fallback={fallback ?? home} />
            <Link
                href={home}
                className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold"
            >
                <AppLogoIcon className="size-8 flex-none" />
                <span className="underline">{name}</span>
            </Link>
        </div>
    );
}
