import { Link, usePage } from '@inertiajs/react';
import {
    LayoutDashboard,
    ShoppingBag,
    Package,
    Bell,
    Inbox,
    List,
    Layers,
    Tag,
    BarChart2,
    CalendarDays,
    Settings,
    CreditCard,
    Users,
} from 'lucide-react';
import AppLogoIcon from '@/components/app-logo-icon';

type SidebarItemData = {
    path: string;
    icon: React.ReactNode;
    label: string;
    count?: 'incoming' | 'payments' | 'changes';
};

type SidebarGroup = { label?: string; items: SidebarItemData[] };

const customerGroups: SidebarGroup[] = [
    {
        items: [
            {
                path: '/dashboard',
                icon: <LayoutDashboard size={17} />,
                label: 'Your orders',
            },
            {
                path: '/catalog',
                icon: <ShoppingBag size={17} />,
                label: 'Catalog',
            },
            {
                path: '/my-orders',
                icon: <Package size={17} />,
                label: 'My orders',
            },
            {
                path: '/notifications',
                icon: <Bell size={17} />,
                label: 'Notifications',
            },
        ],
    },
];

// Most-used first: what needs doing today, then the work in progress, then planning, then setup.
const tailorGroups: SidebarGroup[] = [
    {
        items: [
            {
                path: '/tailor/dashboard',
                icon: <LayoutDashboard size={17} />,
                label: 'Today',
            },
            {
                path: '/notifications',
                icon: <Bell size={17} />,
                label: 'Notifications',
            },
        ],
    },
    {
        label: 'Orders',
        items: [
            {
                path: '/incoming',
                icon: <Inbox size={17} />,
                label: 'New orders',
                count: 'incoming',
            },
            {
                path: '/payments',
                icon: <CreditCard size={17} />,
                label: 'Payments to verify',
                count: 'payments',
            },
            {
                path: '/kanban',
                icon: <Layers size={17} />,
                label: 'Production board',
                count: 'changes',
            },
            {
                path: '/all-orders',
                icon: <List size={17} />,
                label: 'All orders',
            },
        ],
    },
    {
        label: 'Plan',
        items: [
            {
                path: '/calendar',
                icon: <CalendarDays size={17} />,
                label: 'Workload',
            },
            {
                path: '/reports',
                icon: <BarChart2 size={17} />,
                label: 'Reports',
            },
        ],
    },
    {
        label: 'Shop',
        items: [
            {
                path: '/manage-catalog',
                icon: <Tag size={17} />,
                label: 'Manage catalog',
            },
            { path: '/users', icon: <Users size={17} />, label: 'Users' },
        ],
    },
];

type SidebarProps = {
    user: {
        name: string;
        role: 'customer' | 'tailor';
    };
};

export default function Sidebar({ user }: SidebarProps) {
    const { url, props } = usePage();
    const counts = (props as any).counts as {
        incoming: number;
        payments: number;
        changes: number;
    } | null;

    if (!user) {
        return null;
    }

    const current = url.split('?')[0];
    const isActive = (path: string) =>
        current === path || current.startsWith(`${path}/`);

    const role = user.role ?? 'customer';
    const groups = role === 'customer' ? customerGroups : tailorGroups;

    return (
        <aside className="flex h-full w-full flex-shrink-0 flex-col bg-sidebar text-sidebar-foreground md:h-screen md:w-60">
            <div className="border-b border-sidebar-border px-5 py-5">
                <div className="flex items-center gap-2.5">
                    <AppLogoIcon className="size-8 flex-none" />
                    <div>
                        <span className="font-display text-xl leading-none font-bold">
                            Tailor-Ease
                        </span>
                        <p className="mt-1 text-xs text-sidebar-muted">
                            {role === 'customer' ? 'Customer' : 'Shop counter'}
                        </p>
                    </div>
                </div>
            </div>
            <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-4">
                {groups.map((group, index) => (
                    <div
                        key={group.label ?? index}
                        role="group"
                        aria-label={group.label}
                        className={index > 0 ? 'pt-4' : undefined}
                    >
                        {group.label && (
                            <p className="px-3.5 pb-1 text-[0.7rem] font-semibold tracking-wider text-sidebar-muted uppercase">
                                {group.label}
                            </p>
                        )}
                        <div className="space-y-0.5">
                            {group.items.map((item) => (
                                <SidebarItem
                                    key={item.path}
                                    item={item}
                                    active={isActive(item.path)}
                                    badge={
                                        item.count
                                            ? counts?.[item.count]
                                            : undefined
                                    }
                                />
                            ))}
                        </div>
                    </div>
                ))}
            </nav>

            <SidebarFooter user={user} active={isActive('/settings')} />
        </aside>
    );
}

function SidebarItem({
    item,
    active,
    badge,
}: {
    item: SidebarItemData;
    active: boolean;
    badge?: number;
}) {
    return (
        <Link
            href={item.path}
            aria-current={active ? 'page' : undefined}
            className={`group flex min-h-11 w-full items-center justify-between rounded-full px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-sidebar-ring ${
                active
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_3px_0_0_var(--sidebar-primary)]'
                    : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground'
            }`}
        >
            <span className="flex items-center gap-3">
                <span
                    className={
                        active ? 'text-sidebar-primary' : 'text-sidebar-muted'
                    }
                    aria-hidden
                >
                    {item.icon}
                </span>
                {item.label}
            </span>
            {badge ? (
                <span
                    className="flex h-5 min-w-5 items-center justify-center rounded-full bg-sidebar-primary px-1.5 font-mono text-xs font-bold text-sidebar-primary-foreground"
                    aria-label={`${badge} waiting`}
                >
                    {badge}
                </span>
            ) : null}
        </Link>
    );
}

function SidebarFooter({
    user,
    active,
}: {
    user: { name: string; role: string };
    active: boolean;
}) {
    return (
        <div className="border-t border-sidebar-border px-3 py-4">
            <Link
                href="/settings/profile"
                aria-current={active ? 'page' : undefined}
                className="group flex min-h-11 items-center gap-3 rounded-md px-2 py-2 hover:bg-sidebar-accent/60 focus-visible:outline-sidebar-ring"
            >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sidebar-accent text-xs font-semibold text-sidebar-accent-foreground">
                    {getInitials(user.name)}
                </div>
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{user.name}</p>
                    <p className="truncate text-xs text-sidebar-muted capitalize">
                        {user.role} · Settings
                    </p>
                </div>
                <Settings
                    size={14}
                    aria-hidden
                    className="flex-shrink-0 text-sidebar-muted"
                />
            </Link>
        </div>
    );
}

export function getInitials(name?: string) {
    if (!name) {
        return '?';
    }

    return name
        .trim()
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((n) => n[0])
        .join('')
        .toUpperCase();
}
