import { Head, Link, usePage } from '@inertiajs/react';
import AppLogoIcon from '@/components/app-logo-icon';
import { dashboard, login, register } from '@/routes';

const steps = [
    [
        'Choose',
        'Pick a garment from the catalog and set a size for each piece.',
    ],
    [
        'Design',
        'Add your artwork or lay it out on a 3D preview of the garment.',
    ],
    [
        'Pay a deposit',
        'The tailor accepts your order, then you pay the deposit to start it.',
    ],
    [
        'Track',
        'Follow every stage from cutting to ready for pickup or delivery.',
    ],
];

export default function Welcome() {
    const { auth } = usePage().props;
    const button =
        'inline-block rounded-md border border-current px-5 py-2 text-sm font-medium';

    return (
        <>
            <Head title="Custom tailoring, ordered online" />
            <div className="flex min-h-screen flex-col items-center bg-[#FDFDFC] px-6 py-8 text-[#1b1b18] dark:bg-[#0a0a0a] dark:text-[#EDEDEC]">
                <header className="flex w-full max-w-4xl items-center justify-between">
                    <span className="flex items-center gap-2 text-lg font-semibold">
                        <AppLogoIcon className="size-7 fill-current" />
                        Tailor-Ease
                    </span>
                    <nav className="flex gap-3">
                        {auth.user ? (
                            <Link href={dashboard()} className={button}>
                                Dashboard
                            </Link>
                        ) : (
                            <>
                                <Link href={login()} className={button}>
                                    Log in
                                </Link>
                                <Link
                                    href={register()}
                                    className={`${button} bg-[#1b1b18] text-white dark:bg-[#EDEDEC] dark:text-[#0a0a0a]`}
                                >
                                    Register
                                </Link>
                            </>
                        )}
                    </nav>
                </header>

                <main className="flex w-full max-w-4xl flex-1 flex-col justify-center gap-12 py-16">
                    <div>
                        <h1 className="max-w-xl text-4xl font-semibold tracking-tight">
                            Custom tailoring, ordered online.
                        </h1>
                        <p className="mt-4 max-w-xl text-[#706f6c] dark:text-[#A1A09A]">
                            Order made-to-measure garments from your tailor,
                            design them in 3D, and follow each order until it is
                            ready.
                        </p>
                    </div>
                    <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                        {steps.map(([title, text], index) => (
                            <li key={title}>
                                <span className="text-sm text-[#706f6c] dark:text-[#A1A09A]">
                                    {index + 1}
                                </span>
                                <h2 className="font-medium">{title}</h2>
                                <p className="mt-1 text-sm text-[#706f6c] dark:text-[#A1A09A]">
                                    {text}
                                </p>
                            </li>
                        ))}
                    </ol>
                </main>

                <footer className="w-full max-w-4xl text-sm text-[#706f6c] dark:text-[#A1A09A]">
                    <Link href="/privacy" className="underline">
                        Privacy notice / Notis privasi
                    </Link>
                </footer>
            </div>
        </>
    );
}
