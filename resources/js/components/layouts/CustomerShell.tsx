import { Head, Link, usePage } from '@inertiajs/react';
import { Bell, House, Package, Plus, Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import AppLogoIcon from '@/components/app-logo-icon';
import { ButtonMark } from '@/components/atelier/ButtonMark';
import { HeaderActions } from '@/components/layouts/HeaderActions';
import { cn } from '@/lib/utils';

const LINKS = [
    { path: '/dashboard', label: 'Home' },
    { path: '/catalog', label: 'Catalog' },
    { path: '/my-orders', label: 'Orders' },
];

/** Pages that carry their own fixed bar at the bottom of a phone. */
const OWN_BOTTOM_BAR = ['OrderForm'];

function isActive(url: string, path: string): boolean {
    const here = url.split('?')[0];

    return here === path || here.startsWith(`${path}/`);
}

/**
 * The customer's frame: a top bar with the shop's mark, three places to go and one big way to start an order.
 * On a phone the places move to a bar at the bottom with the order button, a sewn button, in the middle.
 */
export function CustomerShell({
    title,
    children,
}: {
    title?: string;
    children: ReactNode;
}) {
    const { url, component, props } = usePage();
    const unread = ((props as { unreadNotifications?: number })
        .unreadNotifications ?? 0) as number;
    const showTabs = !OWN_BOTTOM_BAR.includes(component);

    const tab = (path: string, label: string, icon: ReactNode, badge = 0) => {
        const active = isActive(url, path);

        return (
            <Link
                href={path}
                aria-current={active ? 'page' : undefined}
                className={cn(
                    'relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium',
                    active ? 'text-brass' : 'text-muted-foreground',
                )}
            >
                {active && (
                    <span
                        aria-hidden
                        className="absolute top-0 h-0 w-7 border-t-2 border-dashed border-brass"
                    />
                )}
                <span className="relative" aria-hidden>
                    {icon}
                    {badge > 0 && (
                        <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-thread px-1 font-mono text-[10px] font-bold text-background">
                            {badge}
                        </span>
                    )}
                </span>
                {label}
                {badge > 0 && <span className="sr-only">, {badge} unread</span>}
            </Link>
        );
    };

    return (
        <div className="min-h-svh">
            {title && <Head title={title} />}
            <a
                href="#main"
                className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
            >
                Skip to content
            </a>

            <header className="border-line/60 sticky top-0 z-40 border-b border-dashed bg-background/85 backdrop-blur-md">
                <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:px-8">
                    <Link
                        href="/dashboard"
                        className="flex items-center gap-2.5 rounded-full pr-2"
                    >
                        <AppLogoIcon className="size-8 flex-none" />
                        <span className="font-display text-[22px] leading-none font-bold tracking-tight">
                            Tailor-Ease
                        </span>
                    </Link>

                    <nav
                        aria-label="Main"
                        className="ml-4 hidden items-center gap-1 md:flex"
                    >
                        {LINKS.map((link) => {
                            const active = isActive(url, link.path);

                            return (
                                <Link
                                    key={link.path}
                                    href={link.path}
                                    aria-current={active ? 'page' : undefined}
                                    className={cn(
                                        'relative flex min-h-11 items-center rounded-full px-4 text-[15px] font-medium transition-colors',
                                        active
                                            ? 'text-foreground'
                                            : 'text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    {link.label}
                                    {active && (
                                        <span
                                            aria-hidden
                                            className="absolute inset-x-4 bottom-1.5 border-b-2 border-dashed border-brass"
                                        />
                                    )}
                                </Link>
                            );
                        })}
                    </nav>

                    <div className="ml-auto flex items-center gap-2">
                        <Link
                            href="/catalog"
                            className="hidden min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-transform hover:-translate-y-px md:inline-flex"
                        >
                            <Plus size={16} aria-hidden /> New order
                        </Link>
                        <HeaderActions />
                    </div>
                </div>
            </header>

            <main
                id="main"
                tabIndex={-1}
                className={cn(
                    'mx-auto max-w-7xl px-4 py-6 focus:outline-none md:px-8 md:py-10',
                    showTabs && 'pb-28 md:pb-10',
                )}
            >
                {children}
            </main>

            {showTabs && (
                <nav
                    aria-label="Main"
                    className="border-line/60 fixed inset-x-0 bottom-0 z-40 border-t border-dashed bg-background/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
                >
                    <div className="mx-auto flex max-w-md items-end">
                        {tab('/dashboard', 'Home', <House size={20} />)}
                        {tab('/my-orders', 'Orders', <Package size={20} />)}
                        <Link
                            href="/catalog"
                            aria-label="Start a new order"
                            className="-mt-6 flex w-20 flex-none flex-col items-center gap-0.5 text-[11px] font-semibold text-foreground"
                        >
                            <ButtonMark className="size-14 drop-shadow-[0_6px_10px_rgba(var(--shade),0.45)]" />
                            Order
                        </Link>
                        {tab(
                            '/notifications',
                            'Alerts',
                            <Bell size={20} />,
                            unread,
                        )}
                        {tab('/settings/profile', 'Me', <Settings size={20} />)}
                    </div>
                </nav>
            )}
        </div>
    );
}
