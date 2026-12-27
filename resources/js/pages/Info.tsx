import { Head, Link, usePage } from '@inertiajs/react';
import AppLogoIcon from '@/components/app-logo-icon';
import { INFO_LINKS, INFO_PAGES, SHOP } from '@/content/shop';

const box = 'rounded-2xl border border-border bg-card p-5';

export default function Info({ page }: { page: string }) {
    const { name } = usePage<{ name: string }>().props;
    const info = INFO_PAGES[page];
    const title = info?.title ?? 'Visit us';

    return (
        <>
            <Head title={title} />
            <main className="mx-auto max-w-3xl px-5 py-8 text-foreground">
                <Link
                    href="/"
                    className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold"
                >
                    <AppLogoIcon className="size-8 flex-none" />
                    <span className="underline">{name}</span>
                </Link>

                <nav className="mt-2 flex flex-wrap gap-2" aria-label="Help">
                    {INFO_LINKS.map(([slug, label]) => (
                        <Link
                            key={slug}
                            href={`/help/${slug}`}
                            aria-current={slug === page ? 'page' : undefined}
                            className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold ${
                                slug === page
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-border bg-card hover:bg-muted'
                            }`}
                        >
                            {label}
                        </Link>
                    ))}
                </nav>

                <h1 className="mt-6 font-display text-4xl leading-tight font-bold">
                    {title}
                </h1>

                {info ? (
                    <>
                        <p className="mt-2 text-muted-foreground">
                            {info.intro}
                        </p>
                        <div className="mt-6 space-y-4">
                            {info.sections.map((s) => (
                                <section key={s.title} className={box}>
                                    <h2 className="text-lg font-bold">
                                        {s.title}
                                    </h2>
                                    {s.body.map((p) => (
                                        <p
                                            key={p}
                                            className="mt-2 text-sm leading-relaxed text-muted-foreground"
                                        >
                                            {p}
                                        </p>
                                    ))}
                                </section>
                            ))}
                        </div>
                    </>
                ) : (
                    <div className="mt-6 space-y-4">
                        <section className={box}>
                            <h2 className="text-lg font-bold">{SHOP.name}</h2>
                            <p className="mt-2 text-sm text-muted-foreground">
                                {SHOP.address}
                            </p>
                            <a
                                href={SHOP.mapUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-4 btn-secondary"
                            >
                                Open in maps
                            </a>
                        </section>
                        <section className={box}>
                            <h2 className="text-lg font-bold">Opening hours</h2>
                            <dl className="mt-2 divide-y divide-border text-sm">
                                {SHOP.hours.map(([days, time]) => (
                                    <div
                                        key={days}
                                        className="flex justify-between gap-4 py-2"
                                    >
                                        <dt className="text-muted-foreground">
                                            {days}
                                        </dt>
                                        <dd className="text-right font-semibold">
                                            {time}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </section>
                        <section className={box}>
                            <h2 className="text-lg font-bold">Get in touch</h2>
                            <p className="mt-2 text-sm">
                                <a
                                    className="font-semibold underline"
                                    href={`tel:${SHOP.phone.replace(/[^+\d]/g, '')}`}
                                >
                                    {SHOP.phone}
                                </a>
                            </p>
                            <p className="mt-1 text-sm">
                                <a
                                    className="font-semibold underline"
                                    href={`mailto:${SHOP.email}`}
                                >
                                    {SHOP.email}
                                </a>
                            </p>
                            <p className="mt-3 text-sm text-muted-foreground">
                                For an order you already sent, use the message
                                box on the order page. It reaches the shop
                                fastest.
                            </p>
                        </section>
                    </div>
                )}
            </main>
        </>
    );
}
