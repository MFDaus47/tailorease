import { Link, usePage } from '@inertiajs/react';
import { ArrowRight } from 'lucide-react';
import { BigFigure } from '@/components/atelier/BigFigure';
import { ButtonMark } from '@/components/atelier/ButtonMark';
import { Garment3D } from '@/components/atelier/Garment3D';
import { OrderSwatch } from '@/components/atelier/OrderSwatch';
import type { SwatchOrder } from '@/components/atelier/OrderSwatch';
import { ProductTile } from '@/components/atelier/ProductTile';
import type { TileProduct } from '@/components/atelier/ProductTile';
import { ThreadProgress } from '@/components/atelier/ThreadProgress';
import { formatMytDate } from '@/lib/datetime';
import { garmentFor } from '@/lib/garments';
import { formatRM } from '@/lib/money';
import { orderCopy } from '@/lib/order-copy';
import type { Copy } from '@/lib/order-copy';
import { orderNumber, orderPreviewSrc, orderTitle } from '@/lib/order-label';
import {
    STATUS_LABEL,
    THREAD,
    dueInfo,
    isFinished,
    madeFraction,
    payNow,
    threadIndex,
    waitingOn,
} from '@/lib/order-status';
import { cn } from '@/lib/utils';

type Order = SwatchOrder & { productId?: string | null };

/** "Selamat pagi" to "Selamat malam" by the hour in Malaysia, where the shop and its customers are. */
function greeting(): string {
    const hour = Number(
        new Intl.DateTimeFormat('en-MY', {
            timeZone: 'Asia/Kuala_Lumpur',
            hour: 'numeric',
            hourCycle: 'h23',
        }).format(new Date()),
    );

    return hour < 12
        ? 'Selamat pagi'
        : hour < 14
          ? 'Selamat tengah hari'
          : hour < 19
            ? 'Selamat petang'
            : 'Selamat malam';
}

/** The order to put on the stage: the one that needs you most, then the one due soonest. */
function pickLead(orders: Order[]): Order | undefined {
    const byDue = (a: Order, b: Order) =>
        (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999');
    const needsYou = orders
        .filter(
            (o) =>
                !isFinished(o.status) && waitingOn(o, 'customer').who === 'you',
        )
        .sort(byDue);
    const active = orders.filter((o) => !isFinished(o.status)).sort(byDue);

    return needsYou[0] ?? active[0] ?? orders[0];
}

/** The days left (or late) in a dashed ring like a stitched label, with the due date beside it. */
function DaysTag({
    days,
    late,
    date,
    className,
}: {
    days: number;
    late: boolean;
    date: string;
    className?: string;
}) {
    return (
        <div className={cn('flex items-center gap-4', className)}>
            <DaysRing days={days} late={late} />
            <p className="leading-snug">
                <span className="block text-base font-medium">
                    {days === 0
                        ? 'Due today.'
                        : days < 0
                          ? `${days === -1 ? 'day' : 'days'} late.`
                          : `${days === 1 ? 'day' : 'days'} left.`}
                </span>
                <span className="text-sm text-muted-foreground">
                    Due {formatMytDate(date)}
                </span>
            </p>
        </div>
    );
}

/** A thin dashed ring with the days left in it, like a stitched label. */
function DaysRing({ days, late }: { days: number; late: boolean }) {
    return (
        <span className="relative grid size-24 flex-none place-items-center">
            <svg
                viewBox="0 0 92 78"
                aria-hidden
                className={`absolute inset-0 size-full fill-none stroke-[2.5] ${late ? 'stroke-thread' : 'stroke-brass'}`}
                strokeDasharray="3 5"
                strokeLinecap="round"
            >
                <path d="M46 5C22 4 5 18 6 40s20 34 42 33 40-14 38-36S68 4 40 8" />
            </svg>
            <b className="font-display text-[44px] leading-none font-bold tabular-nums">
                {Math.abs(days)}
            </b>
        </span>
    );
}

function Callout({
    side,
    top,
    title,
    children,
}: {
    side: 'l' | 'r';
    top: string;
    title: string;
    children: string;
}) {
    return (
        <span
            className={`pointer-events-none absolute z-10 hidden max-w-40 text-sm leading-snug text-muted-foreground sm:block ${
                side === 'l' ? 'left-6 text-left' : 'right-6 text-right'
            }`}
            style={{ top }}
        >
            <b className="block font-display text-lg leading-tight text-foreground">
                {title}
            </b>
            {children}
            <i
                aria-hidden
                className={`border-line absolute top-3 w-12 border-t border-dashed ${
                    side === 'l' ? 'left-full ml-3' : 'right-full mr-3'
                }`}
            />
        </span>
    );
}

const STEPS = [
    ['Pick a cut', 'Choose a shirt, polo or jersey from the catalog.'],
    ['Say how many', 'Add sizes and artwork, or design it in 3D.'],
    [
        'Pay half to start',
        'The shop checks your order, then you pay the deposit.',
    ],
];

export default function CustomerDashboard({
    orders = [],
    products = [],
}: {
    orders?: Order[];
    products?: (TileProduct & { description?: string })[];
}) {
    const { auth, shop } = usePage().props as {
        auth?: { user?: { name?: string } };
        shop: { today: string };
    };
    const first = auth?.user?.name?.split(' ')[0] ?? 'there';
    const lead = pickLead(orders);
    const others = orders.filter((o) => o !== lead);
    const live = others.filter((o) => !isFinished(o.status));
    const finished = others.filter((o) => isFinished(o.status)).slice(0, 4);
    const needsYouCount = orders.filter(
        (o) => !isFinished(o.status) && waitingOn(o, 'customer').who === 'you',
    ).length;

    const sample =
        products.find((p) => p.modelPath?.endsWith('polo.glb')) ?? products[0];
    const garment = garmentFor(
        lead ? lead.modelPath : sample?.modelPath,
        lead?.product ?? sample?.name,
    );

    const leadDesign = lead ? orderPreviewSrc(lead) : null;

    const copy: Copy = lead
        ? orderCopy(lead)
        : {
              headline: 'Make something your team wears.',
              say: 'Pick a cut, add sizes and artwork, and the shop sews it. You pay half to start and half when it is ready.',
              action: { label: 'Choose a product', href: '/catalog' },
          };
    const pay = lead ? payNow(lead) : 0;
    const due = lead ? dueInfo(lead.due_date, lead.status, shop.today) : null;
    const step = lead ? threadIndex(lead.status) : -1;
    const building =
        lead !== undefined && step >= 0 && step < THREAD.length - 1;

    return (
        <div className="space-y-16">
            <section
                aria-label={lead ? 'Your latest order' : 'Welcome'}
                className="dark after:border-line/40 relative overflow-hidden rounded-[2rem] bg-stage texture-lamp text-foreground after:pointer-events-none after:absolute after:inset-2.5 after:rounded-[1.5rem] after:border after:border-dashed"
            >
                <div className="grid lg:grid-cols-[1.05fr_1fr]">
                    <div className="order-2 flex flex-col justify-center gap-7 p-6 sm:p-10 lg:order-1 lg:p-14">
                        <div className="space-y-4">
                            <p
                                className="motion-rise text-sm text-muted-foreground"
                                style={{ '--i': 0 } as React.CSSProperties}
                            >
                                {greeting()}, {first}
                                {needsYouCount > 1 &&
                                    ` · ${needsYouCount} orders need you`}
                                {lead && (
                                    <span className="mt-1 block font-semibold text-foreground">
                                        {orderNumber(lead)} · {orderTitle(lead)}
                                    </span>
                                )}
                            </p>
                            <h1
                                className="motion-rise font-display text-[clamp(2.4rem,5.6vw,4.4rem)] leading-[1.02] font-bold tracking-tight text-balance"
                                style={{ '--i': 1 } as React.CSSProperties}
                            >
                                {copy.headline}
                            </h1>
                            <p
                                className="max-w-[34ch] motion-rise text-lg text-muted-foreground"
                                style={{ '--i': 2 } as React.CSSProperties}
                            >
                                {copy.say}
                            </p>
                        </div>

                        {lead && (pay > 0 || (due && lead.due_date)) && (
                            <div
                                className="flex motion-rise flex-wrap items-center gap-x-10 gap-y-5"
                                style={{ '--i': 3 } as React.CSSProperties}
                            >
                                {pay > 0 && (
                                    <BigFigure
                                        amount={pay}
                                        stitch
                                        className="grow basis-60"
                                        caption={`${lead.status === 'ready' ? 'balance' : 'deposit'} to pay now · total ${formatRM(lead.total)}`}
                                    />
                                )}
                                {/* On a wide screen the days sit on the stage instead, to keep this column short. */}
                                {due && lead.due_date && (
                                    <DaysTag
                                        days={due.days}
                                        late={due.tone === 'late'}
                                        date={lead.due_date}
                                        className="lg:hidden"
                                    />
                                )}
                            </div>
                        )}

                        {copy.action && (
                            <div
                                className="flex motion-rise flex-wrap items-center gap-x-6 gap-y-3"
                                style={{ '--i': 4 } as React.CSSProperties}
                            >
                                <Link
                                    href={copy.action.href}
                                    className="inline-flex min-h-14 items-center gap-3 rounded-full bg-primary px-8 text-base font-semibold text-primary-foreground shadow-[0_10px_24px_rgba(var(--shade),0.45)] transition-transform hover:-translate-y-0.5"
                                >
                                    <ButtonMark className="size-6" />
                                    {copy.action.label}
                                </Link>
                                {lead && copy.action.label !== 'Open order' && (
                                    <Link
                                        href={`/order-tracking/${lead.id}`}
                                        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium underline underline-offset-4"
                                    >
                                        See the order{' '}
                                        <ArrowRight size={14} aria-hidden />
                                    </Link>
                                )}
                            </div>
                        )}

                        {lead && step >= 0 && (
                            <div
                                className="motion-rise"
                                style={{ '--i': 5 } as React.CSSProperties}
                            >
                                <h2 className="mb-3 font-display text-xl font-bold">
                                    Where it is{' '}
                                    <small className="font-sans text-sm font-normal text-muted-foreground">
                                        {STATUS_LABEL[lead.status]}, step{' '}
                                        {step + 1} of {THREAD.length}
                                    </small>
                                </h2>
                                <ThreadProgress
                                    status={lead.status}
                                    fulfilment={lead.fulfilment}
                                />
                            </div>
                        )}
                    </div>

                    <div className="relative order-1 min-h-[300px] sm:min-h-[420px] lg:order-2 lg:min-h-[600px]">
                        <div
                            aria-hidden
                            className="absolute inset-0 motion-lamp bg-[radial-gradient(ellipse_70%_55%_at_50%_42%,rgba(255,224,168,0.2),transparent_70%)]"
                        />
                        <span
                            aria-hidden
                            className="border-line absolute inset-x-[20%] bottom-[7%] h-[9%] rounded-[50%] border border-dashed"
                        />
                        <Garment3D
                            model={garment.model}
                            poster={garment.poster}
                            colour={garment.colour}
                            artwork={
                                leadDesign
                                    ? {
                                          url: leadDesign,
                                          sheet: lead?.designSheet,
                                          patternedSleeves:
                                              lead?.designPatternedSleeves,
                                      }
                                    : null
                            }
                            // The poster is a plain shirt: with a design it only stands in, greyed, when 3D cannot run.
                            posterOffColour={leadDesign !== null}
                            posterClass={
                                leadDesign ? 'opacity-40 grayscale' : undefined
                            }
                            mode={building ? 'build' : 'sway'}
                            progress={lead ? madeFraction(lead.status) : 1}
                            label={
                                lead
                                    ? `${orderTitle(lead)}, shown as far as it has been made`
                                    : 'A garment turning slowly'
                            }
                            zoom={1.1}
                            className="absolute inset-0"
                        />
                        {lead && (
                            <>
                                <Callout
                                    side="l"
                                    top="9%"
                                    title={`${lead.quantity} ${lead.quantity === 1 ? 'piece' : 'pieces'}`}
                                >
                                    {lead.product}
                                </Callout>
                                {due && lead.due_date && (
                                    <DaysTag
                                        days={due.days}
                                        late={due.tone === 'late'}
                                        date={lead.due_date}
                                        className="absolute right-8 bottom-[3%] z-10 hidden rounded-full bg-background/60 py-2 pr-6 pl-2 backdrop-blur-sm lg:flex"
                                    />
                                )}
                            </>
                        )}
                    </div>
                </div>
            </section>

            {!lead && (
                <section aria-labelledby="how">
                    <h2 id="how" className="font-display text-3xl font-bold">
                        How an order goes
                    </h2>
                    <ol className="mt-6 grid gap-8 sm:grid-cols-3">
                        {STEPS.map(([title, text]) => (
                            <li key={title} className="flex gap-4">
                                <ButtonMark className="mt-1 size-9 flex-none" />
                                <div>
                                    <p className="font-display text-xl font-bold">
                                        {title}
                                    </p>
                                    <p className="mt-1 text-muted-foreground">
                                        {text}
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ol>
                </section>
            )}

            {live.length > 0 && (
                <section aria-labelledby="also">
                    <h2
                        id="also"
                        className="mb-6 flex flex-wrap items-baseline gap-x-3 font-display text-3xl font-bold"
                    >
                        Also in the shop
                        <small className="font-sans text-base font-normal text-muted-foreground">
                            {live.length}{' '}
                            {live.length === 1 ? 'order' : 'orders'}
                        </small>
                    </h2>
                    <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                        {live.map((order, index) => (
                            <OrderSwatch
                                key={order.id}
                                order={order}
                                tilt={index % 2 === 0 ? -0.5 : 0.6}
                            />
                        ))}
                    </div>
                </section>
            )}

            {finished.length > 0 && (
                <section aria-labelledby="done">
                    <h2
                        id="done"
                        className="mb-3 font-display text-2xl font-bold"
                    >
                        Finished
                    </h2>
                    <ul className="divide-line/50 border-line/50 divide-y divide-dashed border-y border-dashed">
                        {finished.map((order) => (
                            <li key={order.id}>
                                <Link
                                    href={`/order-tracking/${order.id}`}
                                    className="flex min-h-14 items-center justify-between gap-4 py-2 hover:text-primary"
                                >
                                    <span className="min-w-0">
                                        <span className="block truncate font-display text-lg font-bold">
                                            {orderTitle(order)}
                                        </span>
                                        <span className="text-sm text-muted-foreground">
                                            {orderNumber(order)} ·{' '}
                                            {STATUS_LABEL[order.status]}
                                        </span>
                                    </span>
                                    <ArrowRight
                                        size={16}
                                        aria-hidden
                                        className="flex-none text-muted-foreground"
                                    />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {products.length > 0 && (
                <section aria-labelledby="another">
                    <h2
                        id="another"
                        className="mb-6 flex flex-wrap items-baseline gap-x-3 font-display text-3xl font-bold"
                    >
                        {orders.length > 0 ? 'Make another' : 'The catalog'}
                        <small className="font-sans text-base font-normal text-muted-foreground">
                            from{' '}
                            {formatRM(
                                Math.min(...products.map((p) => p.basePrice)),
                            )}{' '}
                            a piece
                        </small>
                    </h2>
                    <div className="-mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 lg:grid-cols-5">
                        {products.slice(0, 5).map((p) => (
                            <ProductTile
                                key={p.id}
                                product={p}
                                className="w-[44vw] flex-none snap-start sm:w-[30vw] md:w-auto"
                            />
                        ))}
                    </div>
                    {orders.length > 0 && (
                        <p className="mt-8 text-sm">
                            <Link
                                href="/my-orders"
                                className="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
                            >
                                See all my orders
                            </Link>
                        </p>
                    )}
                </section>
            )}
        </div>
    );
}
