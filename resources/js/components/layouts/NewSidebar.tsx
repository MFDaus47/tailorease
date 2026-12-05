import { usePage, router } from '@inertiajs/react';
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
    Settings,
    Scissors,
    CreditCard,
    Users,
} from 'lucide-react';
import type { View } from '@/types';

type SidebarItemData = {
    view: View;
    icon: React.ReactNode;
    label: string;
    badge?: number;
    path?: string;
};

const customerItems: SidebarItemData[] = [
    {
        view: 'dashboard' as View,
        path: '/dashboard',
        icon: <LayoutDashboard size={17} />,
        label: 'Dashboard',
    },
    {
        view: 'catalog' as View,
        path: '/catalog',
        icon: <ShoppingBag size={17} />,
        label: 'Apparel Catalog',
    },
    {
        view: 'my-orders' as View,
        path: '/my-orders',
        icon: <Package size={17} />,
        label: 'My Orders',
    },
    {
        view: 'notifications' as View,
        path: '/notifications',
        icon: <Bell size={17} />,
        label: 'Notifications',
    },
];

const tailorItems: SidebarItemData[] = [
    {
        view: 'tailor-dashboard' as View,
        path: '/tailor/dashboard',
        icon: <LayoutDashboard size={17} />,
        label: 'Dashboard',
    },
    {
        view: 'incoming' as View,
        path: '/incoming',
        icon: <Inbox size={17} />,
        label: 'Incoming Orders',
    },
    {
        view: 'all-orders' as View,
        path: '/all-orders',
        icon: <List size={17} />,
        label: 'All Orders',
    },
    {
        view: 'kanban' as View,
        path: '/kanban',
        icon: <Layers size={17} />,
        label: 'Production Board',
    },
    {
        view: 'payments' as View,
        path: '/payments',
        icon: <CreditCard size={17} />,
        label: 'Payments to Verify',
    },
    {
        view: 'manage-catalog' as View,
        path: '/manage-catalog',
        icon: <Tag size={17} />,
        label: 'Manage Catalog',
    },
    {
        view: 'reports' as View,
        path: '/reports',
        icon: <BarChart2 size={17} />,
        label: 'Reports',
    },
    {
        view: 'users' as View,
        path: '/users',
        icon: <Users size={17} />,
        label: 'Users',
    },
    {
        view: 'notifications' as View,
        path: '/notifications',
        icon: <Bell size={17} />,
        label: 'Notifications',
    },
];

type SidebarProps = {
    user: {
        name: string;
        role: 'customer' | 'tailor';
    };
};

export default function Sidebar({ user }: SidebarProps) {
    const { url } = usePage();

    if (!user) {
        return null;
    }

    const isActive = (_view: View, path?: string) => {
        const current = url.split('?')[0];
        const target = path ?? '';

        if (target === '/dashboard') {
            return current === '/dashboard';
        }

        return current === target || current.startsWith(`${target}/`);
    };

    const role = user?.role ?? 'customer';

    const items = role === 'customer' ? customerItems : tailorItems;

    return (
        <aside
            className="flex h-screen w-60 flex-shrink-0 flex-col"
            style={{ background: '#1E1B4B' }}
        >
            <div
                className="border-b px-5 py-5"
                style={{ borderColor: 'rgba(99,102,241,0.2)' }}
            >
                <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500">
                        <Scissors size={16} className="text-white" />
                    </div>
                    <div>
                        <span className="text-sm font-bold tracking-tight text-white">
                            Tailor-Ease
                        </span>
                        <p
                            className="text-xs text-indigo-300"
                            style={{ fontSize: '10px', marginTop: '-1px' }}
                        >
                            {role === 'customer'
                                ? 'Customer Portal'
                                : 'Tailor Dashboard'}
                        </p>
                    </div>
                </div>
            </div>
            <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
                {items.map((item) => (
                    <SidebarItem
                        key={item.view}
                        item={item}
                        active={isActive(item.view, item.path)}
                        onClick={() =>
                            router.visit(item.path ?? `/${item.view}`)
                        }
                    />
                ))}
            </nav>

            <SidebarFooter user={user} />
        </aside>
    );
}

type SidebarItemProps = {
    item: SidebarItemData;
    active: boolean;
    onClick: () => void;
};

function SidebarItem({ item, active, onClick }: SidebarItemProps) {
    return (
        <button
            onClick={onClick}
            className={`group flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150 ${
                active
                    ? 'bg-indigo-500/25 text-white'
                    : 'text-indigo-200 hover:bg-indigo-500/15 hover:text-white'
            }`}
        >
            <span className="flex items-center gap-3">
                <span
                    className={
                        active
                            ? 'text-indigo-300'
                            : 'text-indigo-400 group-hover:text-indigo-300'
                    }
                >
                    {item.icon}
                </span>
                {item.label}
            </span>
            {item.badge && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-500 text-xs font-semibold text-white">
                    {item.badge}
                </span>
            )}
        </button>
    );
}

function SidebarFooter({ user }: { user: { name: string; role: string } }) {
    return (
        <div
            className="border-t px-3 py-4"
            style={{ borderColor: 'rgba(99,102,241,0.2)' }}
        >
            <div className="group flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-indigo-500/10">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">
                    {getInitials(user.name)}
                </div>
                <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-white">
                        {user.name}
                    </p>
                    <p
                        className="truncate text-xs text-indigo-400"
                        style={{ fontSize: '10px' }}
                    >
                        {user.role}
                    </p>
                </div>
                <Settings
                    size={14}
                    className="flex-shrink-0 text-indigo-400 group-hover:text-indigo-200"
                />
            </div>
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
        .map((n) => n[0])
        .join('')
        .toUpperCase();
}
