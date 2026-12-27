import { Head } from '@inertiajs/react';
import AppLogoIcon from '@/components/app-logo-icon';

type ErrorProps = {
    status: number;
    title: string;
    message: string;
};

/** Shown for any failure a person can meet. It stands alone: the page that failed may not have a signed-in user. */
export default function ErrorPage({ status, title, message }: ErrorProps) {
    return (
        <>
            <Head title={title} />
            <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
                <a href="/" className="mb-8 inline-flex items-center gap-2.5">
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
                    <button
                        onClick={() => window.history.back()}
                        className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                    >
                        Go back
                    </button>
                    <a
                        href="/dashboard"
                        className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                    >
                        {status === 419
                            ? 'Sign in again'
                            : 'Go to my dashboard'}
                    </a>
                </div>
            </div>
        </>
    );
}
