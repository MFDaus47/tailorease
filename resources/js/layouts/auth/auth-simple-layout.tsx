import { Link } from '@inertiajs/react';
import AppLogoIcon from '@/components/app-logo-icon';
import { Garment3D } from '@/components/atelier/Garment3D';
import { BackLink } from '@/components/layouts/BackLink';
import { garmentFor } from '@/lib/garments';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

/** Each sign-in page shows a different garment, picked from its title so it stays the same on every visit. */
const MODELS = [
    '/models/polo.glb',
    '/models/vneck_jersey.glb',
    '/models/collared_retro.glb',
    '/models/collarless_short.glb',
    '/models/muslimah_long.glb',
];

function pick(title = ''): string {
    let h = 0;

    for (const ch of title) {
        h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    }

    return MODELS[h % MODELS.length];
}

export default function AuthSimpleLayout({
    children,
    title,
    description,
    back,
}: AuthLayoutProps) {
    const garment = garmentFor(pick(title));

    return (
        <div className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
            <aside className="dark relative hidden overflow-hidden bg-stage texture-lamp text-foreground lg:sticky lg:top-0 lg:block lg:h-svh">
                <Link
                    href={home()}
                    className="absolute top-8 left-10 z-10 flex items-center gap-2.5"
                >
                    <AppLogoIcon className="size-9" />
                    <span className="font-display text-2xl leading-none font-bold tracking-tight">
                        Tailor-Ease
                    </span>
                </Link>
                <div
                    aria-hidden
                    className="absolute inset-0 motion-lamp bg-[radial-gradient(ellipse_65%_50%_at_50%_46%,rgba(255,224,168,0.24),transparent_70%)]"
                />
                <span
                    aria-hidden
                    className="border-line absolute inset-x-[22%] bottom-[24%] h-[8%] rounded-[50%] border border-dashed"
                />
                <Garment3D
                    model={garment.model}
                    poster={garment.poster}
                    colour={garment.colour}
                    zoom={0.78}
                    label={`A ${garment.poster ? 'garment' : 'shirt'} swaying slowly. Drag to turn it.`}
                    className="absolute inset-0 cursor-grab active:cursor-grabbing"
                />
                <p className="absolute right-10 bottom-10 left-10 max-w-[26ch] font-display text-3xl leading-tight font-bold text-balance">
                    Every order, from the first stitch to the last.
                </p>
            </aside>

            <main className="relative flex flex-col items-center justify-center gap-8 px-6 pt-20 pb-10 sm:px-10">
                {back && (
                    <BackLink
                        fallback={back}
                        className="absolute top-5 left-5"
                    />
                )}
                <Link
                    href={home()}
                    className="flex items-center gap-2.5 lg:hidden"
                >
                    <AppLogoIcon className="size-9" />
                    <span className="font-display text-2xl leading-none font-bold tracking-tight">
                        Tailor-Ease
                    </span>
                </Link>

                <div className="w-full max-w-sm space-y-8">
                    <div className="space-y-2">
                        <h1 className="font-display text-[clamp(2rem,4vw,2.6rem)] leading-[1.05] font-bold tracking-tight text-balance">
                            {title}
                        </h1>
                        <p className="text-muted-foreground">{description}</p>
                    </div>
                    <div className="[&_button[type=submit]]:h-12 [&_button[type=submit]]:rounded-full [&_button[type=submit]]:text-base [&_input:not([type=checkbox])]:h-12 [&_input:not([type=checkbox])]:rounded-xl [&_input:not([type=checkbox])]:bg-card">
                        {children}
                    </div>
                </div>
            </main>
        </div>
    );
}
