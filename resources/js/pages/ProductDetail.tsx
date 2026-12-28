import { Head, Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import AppLogoIcon from '@/components/app-logo-icon';
import { productPicture } from '@/lib/garments';
import { formatRM } from '@/lib/money';

type Product = {
    id: string;
    name: string;
    description: string;
    category: string;
    image: string;
    modelPath: string | null;
    basePrice: number;
    depositRate: number;
    sizes: { code: string; surcharge: number; chest: string | null }[];
    fabric: string | null;
    colours: string | null;
    leadTime: string | null;
    minimumOrder: string | null;
};

const TBC = 'To be confirmed';

export default function ProductDetail({ product }: { product: Product }) {
    const [qty, setQty] = useState<Record<string, number>>({});
    const { auth, name } = usePage<{
        auth: { user: { role: string } | null };
        name: string;
    }>().props;
    const facts: [string, string | null][] = [
        ['Fabric', product.fabric],
        ['Colours', product.colours],
        ['Usual lead time', product.leadTime],
        ['Minimum order', product.minimumOrder],
    ];

    // Whole sen, like the server, so the estimate matches the real quote to the sen.
    const totalSen = product.sizes.reduce(
        (sum, size) =>
            sum +
            (qty[size.code] ?? 0) *
                (Math.round(product.basePrice * 100) +
                    Math.round(size.surcharge * 100)),
        0,
    );
    const pieces = Object.values(qty).reduce((a, b) => a + b, 0);
    const depositSen = Math.round(totalSen * product.depositRate);

    return (
        <>
            <Head title={product.name} />
            <main className="mx-auto max-w-5xl px-5 py-8 text-foreground">
                <Link
                    href="/"
                    className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold"
                >
                    <AppLogoIcon className="size-8 flex-none" />
                    <span className="underline">{name}</span>
                </Link>

                <div className="mt-4 grid gap-8 md:grid-cols-2">
                    <div className="relative aspect-[5/6] overflow-hidden rounded-3xl bg-card texture-lamp">
                        <img
                            src={productPicture(product)}
                            alt={product.name}
                            className="absolute inset-0 h-full w-full scale-[1.1] object-contain"
                        />
                    </div>

                    <div className="space-y-6">
                        <header>
                            <p className="text-sm text-muted-foreground">
                                {product.category}
                            </p>
                            <h1 className="font-display text-4xl leading-tight font-bold">
                                {product.name}
                            </h1>
                            <p className="mt-2 text-lg font-semibold">
                                {formatRM(product.basePrice)} each
                                <span className="ml-2 text-sm font-normal text-muted-foreground">
                                    before size extras
                                </span>
                            </p>
                            {product.description && (
                                <p className="mt-3 text-sm text-muted-foreground">
                                    {product.description}
                                </p>
                            )}
                        </header>

                        <dl className="divide-y divide-border rounded-2xl border border-border bg-card text-sm">
                            {facts.map(([label, value]) => (
                                <div
                                    key={label}
                                    className="flex justify-between gap-4 px-4 py-3"
                                >
                                    <dt className="text-muted-foreground">
                                        {label}
                                    </dt>
                                    <dd
                                        className={
                                            value
                                                ? 'text-right font-semibold'
                                                : 'text-right text-muted-foreground'
                                        }
                                    >
                                        {value ?? TBC}
                                    </dd>
                                </div>
                            ))}
                            <div className="flex justify-between gap-4 px-4 py-3">
                                <dt className="text-muted-foreground">
                                    Deposit to start
                                </dt>
                                <dd className="text-right font-semibold">
                                    {Math.round(product.depositRate * 100)}%
                                </dd>
                            </div>
                        </dl>

                        <section>
                            <h2 className="mb-2 text-sm font-bold">Sizes</h2>
                            <ul className="divide-y divide-border rounded-2xl border border-border bg-card text-sm">
                                {product.sizes.map((size) => (
                                    <li
                                        key={size.code}
                                        className="flex justify-between gap-4 px-4 py-2.5"
                                    >
                                        <span>
                                            <span className="font-bold">
                                                {size.code}
                                            </span>
                                            {size.chest && (
                                                <span className="ml-2 text-muted-foreground">
                                                    {size.chest}
                                                </span>
                                            )}
                                        </span>
                                        <span className="shrink-0 text-muted-foreground">
                                            {size.surcharge > 0
                                                ? `+ ${formatRM(size.surcharge)}`
                                                : 'No extra'}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </section>

                        <section className="rounded-2xl border border-border bg-card p-4">
                            <h2 className="text-sm font-bold">
                                Quick price estimate
                            </h2>
                            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                                {product.sizes.map((size) => (
                                    <label
                                        key={size.code}
                                        className="text-xs font-semibold"
                                    >
                                        {size.code}
                                        <input
                                            type="number"
                                            inputMode="numeric"
                                            min={0}
                                            max={999}
                                            value={qty[size.code] ?? ''}
                                            placeholder="0"
                                            onChange={(e) =>
                                                setQty({
                                                    ...qty,
                                                    [size.code]: Math.min(
                                                        999,
                                                        Math.max(
                                                            0,
                                                            Math.floor(
                                                                Number(
                                                                    e.target
                                                                        .value,
                                                                ) || 0,
                                                            ),
                                                        ),
                                                    ),
                                                })
                                            }
                                            className="mt-1 h-11 w-full rounded-md border border-border bg-background px-2 text-sm focus:border-ring focus:ring-2 focus:ring-ring/20 focus:outline-none"
                                        />
                                    </label>
                                ))}
                            </div>
                            <p className="mt-3 text-sm" aria-live="polite">
                                {pieces > 0 ? (
                                    <>
                                        <span className="font-bold">
                                            {formatRM(totalSen / 100)}
                                        </span>{' '}
                                        for {pieces} piece
                                        {pieces === 1 ? '' : 's'}. Deposit{' '}
                                        {formatRM(depositSen / 100)}.
                                    </>
                                ) : (
                                    <span className="text-muted-foreground">
                                        Type how many of each size to see a
                                        rough total.
                                    </span>
                                )}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Only an estimate. The shop confirms the final
                                price when it accepts your order.{' '}
                                <Link
                                    href="/help/size-guide"
                                    className="underline"
                                >
                                    Size guide
                                </Link>
                            </p>
                        </section>

                        {/* Ordering is for customers: the shop's own account would only meet "You can't open this". */}
                        <Link
                            href={
                                auth.user?.role === 'tailor'
                                    ? '/manage-catalog'
                                    : `/order-form?product=${product.id}`
                            }
                            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground"
                        >
                            {!auth.user
                                ? 'Sign in to design and order'
                                : auth.user.role === 'tailor'
                                  ? 'Edit in the catalog'
                                  : 'Design and order this'}
                        </Link>
                    </div>
                </div>
            </main>
        </>
    );
}
