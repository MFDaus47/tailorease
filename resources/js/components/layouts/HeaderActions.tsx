import { Link, router, usePage } from '@inertiajs/react';
import {
    Bell,
    ChevronDown,
    LogOut,
    Monitor,
    Moon,
    Settings,
    Sun,
} from 'lucide-react';
import { useEffect } from 'react';
import { getInitials } from '@/components/layouts/NewSidebar';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAppearance } from '@/hooks/use-appearance';
import type { Appearance } from '@/hooks/use-appearance';
import { logout } from '@/routes';

const MODES: { mode: Appearance; label: string; icon: typeof Sun }[] = [
    { mode: 'light', label: 'Light', icon: Sun },
    { mode: 'system', label: 'Match my device', icon: Monitor },
    { mode: 'dark', label: 'Dark', icon: Moon },
];

/** The theme switch, notifications and account menu. The tailor header and the customer top bar both use it. */
export function HeaderActions() {
    const {
        auth,
        notifications = [],
        unreadNotifications = 0,
    } = usePage().props as any;
    const user = auth?.user;
    const userId = user?.id;
    const notifs = notifications as {
        id: string;
        title: string;
        body: string;
        time: string;
        read: boolean;
        orderId: string | null;
    }[];
    const unread = unreadNotifications as number;
    const { appearance, updateAppearance } = useAppearance();

    // Refresh the bell and the tailor's sidebar badges while the tab is visible. Not a websocket: one small partial reload every 30 s.
    useEffect(() => {
        if (!userId) {
            return;
        }

        const id = window.setInterval(() => {
            if (document.visibilityState === 'visible') {
                router.reload({
                    only: ['notifications', 'unreadNotifications', 'counts'],
                });
            }
        }, 30000);

        return () => window.clearInterval(id);
    }, [userId]);

    return (
        <div className="flex items-center gap-1 md:gap-2">
            <div
                role="group"
                aria-label="Colour theme"
                className="mr-1 hidden items-center rounded-full bg-muted p-0.5 sm:flex"
            >
                {MODES.map(({ mode, label, icon: Icon }) => (
                    <button
                        key={mode}
                        type="button"
                        onClick={() => updateAppearance(mode)}
                        aria-label={label}
                        aria-pressed={appearance === mode}
                        className={`flex size-9 items-center justify-center rounded-full transition-colors ${
                            appearance === mode
                                ? 'bg-card text-foreground shadow-sm'
                                : 'text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        <Icon size={15} aria-hidden />
                    </button>
                ))}
            </div>

            <DropdownMenu>
                <DropdownMenuTrigger
                    aria-label={
                        unread > 0
                            ? `Notifications, ${unread} unread`
                            : 'Notifications'
                    }
                    className="relative flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                    <Bell size={18} aria-hidden />
                    {unread > 0 && (
                        <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-[10px] font-medium text-primary-foreground">
                            {unread}
                        </span>
                    )}
                </DropdownMenuTrigger>
                <DropdownMenuContent
                    align="end"
                    className="w-[min(20rem,calc(100vw-1.5rem))]"
                >
                    <div className="flex items-center justify-between px-2 py-1.5">
                        <DropdownMenuLabel className="p-0 font-display text-base">
                            Notifications
                        </DropdownMenuLabel>
                        {unread > 0 && (
                            <button
                                type="button"
                                onClick={() =>
                                    router.post('/notifications/read-all')
                                }
                                className="min-h-8 px-1 text-xs font-medium text-primary underline-offset-2 hover:underline"
                            >
                                Mark all read
                            </button>
                        )}
                    </div>
                    <DropdownMenuSeparator />
                    <div className="max-h-80 overflow-y-auto">
                        {notifs.length === 0 && (
                            <p className="px-3 py-4 text-sm text-muted-foreground">
                                Nothing yet. Updates about your orders show up
                                here.
                            </p>
                        )}
                        {notifs.map((n) => (
                            <DropdownMenuItem
                                key={n.id}
                                asChild
                                className="items-start gap-3 py-2.5"
                            >
                                <Link
                                    href={
                                        n.orderId
                                            ? `/order-tracking/${n.orderId}`
                                            : '/notifications'
                                    }
                                    onClick={() => {
                                        if (!n.read) {
                                            router.post(
                                                `/notifications/${n.id}/read`,
                                                {},
                                                { preserveState: true },
                                            );
                                        }
                                    }}
                                >
                                    <span
                                        aria-hidden
                                        className={`mt-1.5 h-2 w-2 flex-shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-primary'}`}
                                    />
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-sm font-semibold text-foreground">
                                            {!n.read && (
                                                <span className="sr-only">
                                                    Unread:{' '}
                                                </span>
                                            )}
                                            {n.title}
                                        </span>
                                        <span className="mt-0.5 block text-xs text-muted-foreground">
                                            {n.body}
                                        </span>
                                        <span className="mt-1 block text-xs text-muted-foreground">
                                            {n.time}
                                        </span>
                                    </span>
                                </Link>
                            </DropdownMenuItem>
                        ))}
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                        <Link
                            href="/notifications"
                            className="justify-center text-sm font-medium text-primary"
                        >
                            See all notifications
                        </Link>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
                <DropdownMenuTrigger className="flex min-h-11 items-center gap-2 rounded-full px-1.5 hover:bg-muted sm:pr-2">
                    <span
                        aria-hidden
                        className="flex size-9 items-center justify-center rounded-full bg-brass text-xs font-bold text-background"
                    >
                        {getInitials(user?.name)}
                    </span>
                    <span className="sr-only text-sm font-medium text-foreground lg:not-sr-only">
                        {user?.name}
                    </span>
                    <span className="sr-only">, account menu</span>
                    <ChevronDown
                        size={14}
                        aria-hidden
                        className="hidden text-muted-foreground sm:block"
                    />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel>
                        <span className="block text-sm font-semibold">
                            {user?.name}
                        </span>
                        <span className="block text-xs font-normal text-muted-foreground">
                            {user?.email}
                        </span>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild className="min-h-11">
                        <Link href="/settings/profile">
                            <Settings size={14} aria-hidden /> Settings
                        </Link>
                    </DropdownMenuItem>
                    {/* The theme switch is hidden on a phone, so it lives here too. */}
                    {MODES.map(({ mode, label, icon: Icon }) => (
                        <DropdownMenuItem
                            key={mode}
                            className="min-h-11 sm:hidden"
                            onSelect={() => updateAppearance(mode)}
                        >
                            <Icon size={14} aria-hidden /> {label}
                            {appearance === mode && (
                                <span className="ml-auto text-xs text-muted-foreground">
                                    On
                                </span>
                            )}
                        </DropdownMenuItem>
                    ))}
                    <DropdownMenuItem
                        className="min-h-11"
                        onSelect={() => router.post(logout())}
                    >
                        <LogOut size={14} aria-hidden /> Sign out
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    );
}
