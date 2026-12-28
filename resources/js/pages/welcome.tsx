import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import AppLogoIcon from '@/components/app-logo-icon';
import { ButtonMark } from '@/components/atelier/ButtonMark';
import { Garment3D } from '@/components/atelier/Garment3D';
import { ProductTile } from '@/components/atelier/ProductTile';
import type { TileProduct } from '@/components/atelier/ProductTile';
import { INFO_LINKS } from '@/content/shop';
import { garmentFor } from '@/lib/garments';
import { homePath } from '@/lib/home-path';
import { formatRM } from '@/lib/money';
import { cn } from '@/lib/utils';
import { dashboard, login, register } from '@/routes';

type Product = TileProduct & { description?: string };

/** Cloth colours the visitor can try on the hero garment. */
const CLOTHS = [
    { name: 'Racing green', hex: '#1d6b4f' },
    { name: 'Brick red', hex: '#c8452b' },
    { name: 'Navy', hex: '#1d4a73' },
    { name: 'Marigold', hex: '#e0a21b' },
    { name: 'Plum', hex: '#7a4a6a' },
    { name: 'Charcoal', hex: '#2b2d33' },
];

/** The seven stops an order passes, as a visitor reads them. */
const STOPS = [
    [
        'Sent',
        'You send the order with sizes, artwork and the date you need it.',
    ],
    [
        'Accepted',
        'The shop checks it and confirms the price and any delivery fee.',
    ],
    ['Deposit in', 'You pay half to start. The shop confirms it has arrived.'],
    [
        'Being sewn',
        'Cutting and sewing begin. Your garment grows from the hem up.',
    ],
    ['Quality check', 'Every piece is looked over before it is packed.'],
    ['Ready', 'You hear the moment it is ready. Pay the balance.'],
    ['Collected', 'You collect it, or the shop delivers it. Done.'],
];

/** How much of the garment is made at the middle of each stop, the same fractions the order page uses. */
const MADE_AT = [0, 0.04, 0.15, 0.58, 0.9, 1, 1];

/** The garment's progress for how far the reader has scrolled, easing between the stops. */
function made(through: number): number {
    const x = Math.min(
        MADE_AT.length - 1,
        Math.max(0, through * STOPS.length - 0.5),
    );
    const i = Math.floor(x);

    return (
        MADE_AT[i] +
        (MADE_AT[Math.min(MADE_AT.length - 1, i + 1)] - MADE_AT[i]) * (x - i)
    );
}

const PROMISES = [
    [
        'You see the price first',
        'Every cut shows its price per piece, and the order form adds it up as you choose sizes.',
    ],
    [
        'Half to start, half at the end',
        'Pay the deposit once the shop accepts. Pay the balance when it is ready. Invoices and receipts come as PDFs.',
    ],
    [
        'You always know where it is',
        'Each stage sends you a notice, and you can message the shop from the order page.',
    ],
];

/** How far (0 to 1) the reader has scrolled through an element, measured from the middle of the screen. */
function useScrollThrough(ref: React.RefObject<HTMLElement | null>): number {
    const [progress, setProgress] = useState(0);

    useEffect(() => {
        let frame = 0;
        const measure = () => {
            frame = 0;
            const el = ref.current;

            if (!el) {
                return;
            }

            const box = el.getBoundingClientRect();
            const raw = (window.innerHeight * 0.55 - box.top) / box.height;

            setProgress(Math.round(Math.min(1, Math.max(0, raw)) * 100) / 100);
        };
        const queue = () => {
            frame ||= requestAnimationFrame(measure);
        };

        queue();
        window.addEventListener('scroll', queue, { passive: true });
        window.addEventListener('resize', queue);

        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('scroll', queue);
            window.removeEventListener('resize', queue);
        };
    }, [ref]);

    return progress;
}

function Brand() {
    return (
        <Link href="/" className="flex items-center gap-2.5">
            <AppLogoIcon className="size-9 flex-none" />
            <span className="font-display text-2xl leading-none font-bold tracking-tight whitespace-nowrap">
                Tailor-Ease
            </span>
        </Link>
    );
}

export default function Welcome({ products = [] }: { products?: Product[] }) {
    const { auth } = usePage().props;
    const signedIn = Boolean(auth.user);
    const start = !signedIn
        ? register()
        : auth.user.role === 'tailor'
          ? dashboard()
          : '/catalog';
    const polo =
        products.find((p) => p.modelPath?.endsWith('polo.glb')) ?? products[0];
    const base = garmentFor(polo?.modelPath ?? '/models/polo.glb', 'polo');
    const [cloth, setCloth] = useState(base.colour);
    const steps = useRef<HTMLOListElement>(null);
    const through = useScrollThrough(steps);
    const active = Math.min(
        STOPS.length - 1,
        Math.floor(through * STOPS.length),
    );
    const cheapest = products.length
        ? Math.min(...products.map((p) => p.basePrice))
        : null;
    const rise = (i: number) => ({ '--i': i }) as CSSProperties;

    return (
        <>
            <Head title="Custom team wear, ordered online" />

            <section className="dark relative isolate overflow-hidden bg-stage texture-lamp text-foreground">
                <header className="relative z-20 mx-auto flex h-20 max-w-7xl items-center gap-6 px-4 md:px-8">
                    <Brand />
                    <nav
                        aria-label="On this page"
                        className="ml-6 hidden items-center gap-1 sm:flex"
                    >
                        <a
                            href="#how"
                            className="flex min-h-11 items-center rounded-full px-4 text-[15px] font-medium text-muted-foreground hover:text-foreground"
                        >
                            How it works
                        </a>
                        <a
                            href="#cuts"
                            className="flex min-h-11 items-center rounded-full px-4 text-[15px] font-medium text-muted-foreground hover:text-foreground"
                        >
                            The cuts
                        </a>
                    </nav>
                    <div className="ml-auto flex items-center gap-2">
                        {signedIn ? (
                            <Link
                                href={homePath(auth.user.role)}
                                className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
                            >
                                {auth.user.role === 'tailor'
                                    ? 'Shop counter'
                                    : 'Your orders'}
                            </Link>
                        ) : (
                            <>
                                <Link
                                    href={login()}
                                    className="inline-flex min-h-11 items-center rounded-full px-4 text-[15px] font-medium whitespace-nowrap hover:bg-muted"
                                >
                                    Log in
                                </Link>
                                <Link
                                    href={register()}
                                    className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold whitespace-nowrap text-primary-foreground"
                                >
                                    <span className="sm:hidden">Order</span>
                                    <span className="hidden sm:inline">
                                        Start an order
                                    </span>
                                </Link>
                            </>
                        )}
                    </div>
                </header>

                <div className="mx-auto grid max-w-7xl items-center gap-4 px-4 pb-16 md:px-8 lg:min-h-[calc(100svh-5rem)] lg:grid-cols-[1.05fr_1fr] lg:pb-10">
                    <div className="order-2 space-y-8 lg:order-1">
                        <h1
                            className="motion-rise font-display text-[clamp(2.8rem,6.2vw,5.4rem)] leading-[1] font-bold tracking-tight text-balance"
                            style={rise(0)}
                        >
                            Design it on screen. We sew it for real.
                        </h1>
                        <p
                            className="max-w-[36ch] motion-rise text-lg text-muted-foreground sm:text-xl"
                            style={rise(1)}
                        >
                            Choose a cut, place your artwork on it in 3D, enter
                            the sizes and pay half to start. Then follow every
                            stage until it is ready.
                        </p>
                        <div
                            className="flex motion-rise flex-wrap items-center gap-x-6 gap-y-3"
                            style={rise(2)}
                        >
                            <Link
                                href={start}
                                className="inline-flex min-h-14 items-center gap-3 rounded-full bg-primary px-8 text-base font-semibold text-primary-foreground shadow-[0_10px_24px_rgba(var(--shade),0.45)] transition-transform hover:-translate-y-0.5"
                            >
                                <ButtonMark className="size-6" />
                                Start an order
                            </Link>
                            <a
                                href="#cuts"
                                className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-medium underline underline-offset-4"
                            >
                                See the cuts{' '}
                                <ArrowRight size={14} aria-hidden />
                            </a>
                        </div>
                        {cheapest !== null && (
                            <p
                                className="motion-rise text-sm text-muted-foreground"
                                style={rise(3)}
                            >
                                From {formatRM(cheapest)} a piece. Half to
                                start, half when it is ready. Collect it or have
                                it delivered.
                            </p>
                        )}
                    </div>

                    <div className="relative order-1 min-h-[400px] sm:min-h-[520px] lg:order-2 lg:h-[min(720px,calc(100svh-6rem))]">
                        <div
                            aria-hidden
                            className="absolute inset-0 motion-lamp bg-[radial-gradient(ellipse_65%_55%_at_50%_44%,rgba(255,224,168,0.26),transparent_70%)]"
                        />
                        <span
                            aria-hidden
                            className="border-line absolute inset-x-[18%] bottom-[17%] h-[8%] rounded-[50%] border border-dashed"
                        />
                        <Garment3D
                            model={base.model}
                            poster={base.poster}
                            colour={cloth}
                            label={`A ${CLOTHS.find((c) => c.hex === cloth)?.name.toLowerCase() ?? 'cloth'} polo, turning slowly. Drag to turn it.`}
                            zoom={0.94}
                            className="absolute inset-0 cursor-grab active:cursor-grabbing"
                        />
                        <span className="pointer-events-none absolute top-[24%] left-0 hidden max-w-40 text-sm leading-snug text-muted-foreground md:block">
                            <b className="block font-display text-lg text-foreground">
                                Your artwork
                            </b>
                            placed on the garment in 3D
                            <i
                                aria-hidden
                                className="border-line absolute top-3 left-full ml-3 w-24 border-t border-dashed"
                            />
                        </span>
                        <span className="pointer-events-none absolute right-0 bottom-[34%] hidden max-w-40 text-right text-sm leading-snug text-muted-foreground md:block">
                            <b className="block font-display text-lg text-foreground">
                                Any mix of sizes
                            </b>
                            in one order
                            <i
                                aria-hidden
                                className="border-line absolute top-3 right-full mr-3 w-24 border-t border-dashed"
                            />
                        </span>

                        <div
                            role="group"
                            aria-label="Try a cloth colour"
                            className="absolute inset-x-0 bottom-1 flex items-center justify-center gap-0.5"
                        >
                            {CLOTHS.map((c) => (
                                <button
                                    key={c.hex}
                                    type="button"
                                    aria-label={c.name}
                                    aria-pressed={cloth === c.hex}
                                    onClick={() => setCloth(c.hex)}
                                    className="grid size-11 place-items-center rounded-full"
                                >
                                    <span
                                        className={cn(
                                            'size-6 rounded-full shadow-[0_2px_6px_rgba(0,0,0,0.5)] ring-offset-2 ring-offset-background transition-transform',
                                            cloth === c.hex
                                                ? 'scale-110 ring-2 ring-brass'
                                                : 'ring-line/60 ring-1',
                                        )}
                                        style={{ background: c.hex }}
                                    />
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            <section
                id="how"
                aria-labelledby="how-title"
                className="scroll-mt-4 py-20 md:py-28"
            >
                <div className="mx-auto max-w-7xl px-4 md:px-8">
                    <div className="max-w-2xl">
                        <h2
                            id="how-title"
                            className="font-display text-[clamp(2.2rem,5vw,3.8rem)] leading-[1.05] font-bold tracking-tight text-balance"
                        >
                            Follow it from the first stitch.
                        </h2>
                        <p className="mt-4 text-lg text-muted-foreground">
                            Every order moves along the same thread. You always
                            see which stop it has reached, and what is waiting
                            on you.
                        </p>
                    </div>

                    <div className="mt-10 lg:grid lg:grid-cols-[1fr_1.1fr] lg:gap-16">
                        <div className="sticky top-3 z-20 -mx-4 bg-background/90 px-4 pb-3 backdrop-blur-md lg:static lg:order-2 lg:mx-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
                            <div className="dark relative h-[38svh] overflow-hidden rounded-[2rem] bg-stage texture-lamp text-foreground lg:sticky lg:top-8 lg:h-[min(640px,calc(100svh-4rem))]">
                                <span
                                    aria-hidden
                                    className="border-line absolute inset-x-[20%] bottom-[7%] h-[8%] rounded-[50%] border border-dashed"
                                />
                                <Garment3D
                                    model={base.model}
                                    poster={base.poster}
                                    colour={base.colour}
                                    mode="build"
                                    progress={made(through)}
                                    label="A garment being made, a little more of it as you scroll"
                                    zoom={1.12}
                                    className="absolute inset-0"
                                />
                                <p
                                    aria-live="off"
                                    className="pointer-events-none absolute top-4 left-5 font-display text-lg font-bold"
                                >
                                    {STOPS[active][0]}
                                    <span className="ml-2 font-sans text-sm font-normal text-muted-foreground">
                                        step {active + 1} of {STOPS.length}
                                    </span>
                                </p>
                            </div>
                        </div>

                        <ol ref={steps} className="mt-4 lg:order-1 lg:mt-0">
                            {STOPS.map(([title, text], i) => {
                                const state =
                                    i < active
                                        ? 'sewn'
                                        : i === active
                                          ? 'now'
                                          : 'todo';

                                return (
                                    <li
                                        key={title}
                                        aria-current={
                                            state === 'now' ? 'step' : undefined
                                        }
                                        className={cn(
                                            'relative flex min-h-[34svh] items-center gap-5 transition-opacity duration-500 lg:min-h-[42svh]',
                                            state === 'todo' && 'opacity-80',
                                        )}
                                    >
                                        {i < STOPS.length - 1 && (
                                            <span
                                                aria-hidden
                                                className={cn(
                                                    'absolute top-1/2 left-[22px] h-full border-l-2 border-dashed',
                                                    i < active
                                                        ? 'border-thread'
                                                        : 'border-line',
                                                )}
                                            />
                                        )}
                                        <ButtonMark
                                            state={state}
                                            className="relative z-10 size-11 flex-none"
                                        />
                                        <div>
                                            <h3 className="font-display text-3xl leading-tight font-bold">
                                                {title}
                                            </h3>
                                            <p className="mt-1.5 max-w-[34ch] text-lg text-muted-foreground">
                                                {text}
                                            </p>
                                        </div>
                                    </li>
                                );
                            })}
                        </ol>
                    </div>
                </div>
            </section>

            {products.length > 0 && (
                <section
                    id="cuts"
                    aria-labelledby="cuts-title"
                    className="scroll-mt-4 pb-20 md:pb-28"
                >
                    <div className="mx-auto max-w-7xl px-4 md:px-8">
                        <div className="flex flex-wrap items-end justify-between gap-4">
                            <div className="max-w-xl">
                                <h2
                                    id="cuts-title"
                                    className="font-display text-[clamp(2.2rem,5vw,3.8rem)] leading-[1.05] font-bold tracking-tight"
                                >
                                    Pick a cut.
                                </h2>
                                <p className="mt-4 text-lg text-muted-foreground">
                                    Prices are per piece. Open one to see its
                                    sizes and work out a price.
                                </p>
                            </div>
                            <Link
                                href="/catalog"
                                className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-medium underline underline-offset-4"
                            >
                                Open the catalog{' '}
                                <ArrowRight size={14} aria-hidden />
                            </Link>
                        </div>
                        <div className="-mx-4 mt-10 flex snap-x scroll-px-4 gap-5 overflow-x-auto px-4 pb-3 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 lg:grid-cols-5">
                            {products.slice(0, 5).map((p) => (
                                <ProductTile
                                    key={p.id}
                                    product={p}
                                    href={`/cuts/${p.id}`}
                                    className="w-[62vw] flex-none snap-start sm:w-[34vw] md:w-auto"
                                />
                            ))}
                        </div>
                    </div>
                </section>
            )}

            <section
                aria-label="What you can count on"
                className="border-line/50 border-y border-dashed py-16 md:py-20"
            >
                <div className="mx-auto grid max-w-7xl gap-10 px-4 md:grid-cols-3 md:gap-0 md:px-8">
                    {PROMISES.map(([title, text], i) => (
                        <div
                            key={title}
                            className={cn(
                                'md:px-8',
                                i === 0 && 'md:pl-0',
                                i > 0 &&
                                    'md:border-line/50 md:border-l md:border-dashed',
                            )}
                        >
                            <h3 className="font-display text-[26px] leading-tight font-bold text-balance">
                                {title}
                            </h3>
                            <p className="mt-3 max-w-[38ch] text-lg text-muted-foreground">
                                {text}
                            </p>
                        </div>
                    ))}
                </div>
            </section>

            <section className="dark relative overflow-hidden bg-stage texture-lamp text-foreground">
                <div className="mx-auto grid max-w-7xl items-center gap-6 px-4 py-20 md:px-8 md:py-28 lg:grid-cols-2">
                    <div className="space-y-8">
                        <h2 className="font-display text-[clamp(2.5rem,6vw,4.8rem)] leading-[1] font-bold tracking-tight text-balance">
                            Send the shop your first order.
                        </h2>
                        <p className="max-w-[34ch] text-lg text-muted-foreground">
                            It takes a few minutes. Stop halfway and your design
                            waits for you on this device.
                        </p>
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                            <Link
                                href={start}
                                className="inline-flex min-h-14 items-center gap-3 rounded-full bg-primary px-8 text-base font-semibold text-primary-foreground shadow-[0_10px_24px_rgba(var(--shade),0.45)] transition-transform hover:-translate-y-0.5"
                            >
                                <ButtonMark className="size-6" />
                                Start an order
                            </Link>
                            {!signedIn && (
                                <Link
                                    href={login()}
                                    className="inline-flex min-h-11 items-center text-[15px] font-medium underline underline-offset-4"
                                >
                                    I already have an account
                                </Link>
                            )}
                        </div>
                    </div>
                    <div className="relative mx-auto aspect-[5/6] w-full max-w-md">
                        {products.slice(0, 3).map((p, i) => (
                            <img
                                key={p.id}
                                src={
                                    garmentFor(p.modelPath, p.name).poster ??
                                    p.image
                                }
                                alt=""
                                loading="lazy"
                                className="absolute h-[78%] object-contain drop-shadow-[0_18px_22px_rgba(0,0,0,0.45)]"
                                style={{
                                    left: `${[0, 30, 14][i]}%`,
                                    top: `${[14, 4, 22][i]}%`,
                                    transform: `rotate(${[-7, 5, -1][i]}deg)`,
                                    zIndex: [1, 0, 2][i],
                                }}
                            />
                        ))}
                    </div>
                </div>
                <footer className="border-line/40 mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 border-t border-dashed px-4 py-6 text-sm text-muted-foreground md:px-8">
                    <Brand />
                    <nav className="flex flex-wrap gap-x-4" aria-label="Help">
                        {INFO_LINKS.map(([slug, label]) => (
                            <Link
                                key={slug}
                                href={`/help/${slug}`}
                                className="inline-flex min-h-11 items-center underline underline-offset-4"
                            >
                                {label}
                            </Link>
                        ))}
                        <Link
                            href="/privacy"
                            className="inline-flex min-h-11 items-center underline underline-offset-4"
                        >
                            Privacy notice / Notis privasi
                        </Link>
                    </nav>
                </footer>
            </section>
        </>
    );
}
