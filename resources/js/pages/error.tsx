import { Head, usePage } from '@inertiajs/react';
import AppLogoIcon from '@/components/app-logo-icon';
import { homePath } from '@/lib/home-path';

type ErrorProps = {
    status: number;
    title: string;
    message: string;
};

/** Shown for any failure a person can meet. It stands alone: the page that failed may not have a signed-in user. */
export default function ErrorPage({ status, title, message }: ErrorProps) {
    // A wrong address never reaches the sign-in check, so "nobody" can also mean "not known here".
    const { auth } = usePage<{
        auth?: { user: { role: string } | null };
    }>().props;
    const home = homePath(auth?.user?.role);
    const [href, label] =
        status === 419
            ? ['/dashboard', 'Sign in again']
            : auth?.user
              ? [home, 'Go to my dashboard']
              : [home, 'Go to the home page'];

    return (
        <>
            <Head title={title} />
            <div className="flex min-h-svh flex-col items-center justify-center bg-background px-6 text-center">
                <a
                    href={home}
                    className="mb-8 inline-flex items-center gap-2.5"
                >
                    <AppLogoIcon className="size-10 flex-none" />
                    <span className="font-display text-2xl leading-none font-bold tracking-tight">
                        Tailor-Ease
                    </span>
                </a>
                <p className="text-6xl font-bold text-primary">{status}</p>
                <h1 className="mt-4 text-2xl font-semibold text-foreground">
                    {title}
                </h1>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">
                    {message}
                </p>
                <div className="mt-8 flex gap-3">
                    {window.history.length > 1 && (
                        <button
                            type="button"
                            onClick={() => window.history.back()}
                            className="min-h-11 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                        >
                            Go back
                        </button>
                    )}
                    <a
                        href={href}
                        className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                    >
                        {label}
                    </a>
                </div>
            </div>
        </>
    );
}
