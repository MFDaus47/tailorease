import { Head, Link, usePage } from '@inertiajs/react';
import AppLogoIcon from '@/components/app-logo-icon';
import { homePath } from '@/lib/home-path';

/** Where a phone lands after paying from the shop's QR. Only the shop's screen knows the result. */
export default function PayDone() {
    const { auth } = usePage().props;

    return (
        <main className="flex min-h-dvh items-center justify-center bg-background p-6 text-center">
            <Head title="Payment" />
            <div className="max-w-sm space-y-2">
                <Link
                    href={homePath(auth?.user?.role)}
                    className="mb-6 inline-flex min-h-11 items-center gap-2.5"
                >
                    <AppLogoIcon className="size-9 flex-none" />
                    <span className="font-display text-2xl leading-none font-bold tracking-tight">
                        Tailor-Ease
                    </span>
                </Link>
                <h1 className="font-display text-2xl font-bold text-foreground">
                    Back to the counter
                </h1>
                <p className="text-muted-foreground">
                    Show the shop your phone. Their screen shows whether the
                    payment went through. You can close this page after that.
                </p>
            </div>
        </main>
    );
}
