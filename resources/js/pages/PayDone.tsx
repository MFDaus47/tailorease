import { Head } from '@inertiajs/react';

/** Where a phone lands after paying from the shop's QR. Only the shop's screen knows the result. */
export default function PayDone() {
    return (
        <main className="flex min-h-dvh items-center justify-center bg-background p-6 text-center">
            <Head title="Payment" />
            <div className="max-w-sm space-y-2">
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
