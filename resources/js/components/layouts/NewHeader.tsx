import { usePage, router } from '@inertiajs/react';
import {
    Search,
    Moon,
    Sun,
    Bell,
    ChevronDown,
    User,
    Settings,
    LogOut,
} from 'lucide-react';
import { useState } from 'react';
import { getInitials } from '@/components/layouts/NewSidebar';
import { useAppearance } from '@/hooks/use-appearance';
import { logout } from '@/routes';

export default function Header() {
    const {
        auth,
        notifications = [],
        unreadNotifications = 0,
    } = usePage().props as any;
    const user = auth?.user;
    const notifs = notifications as {
        id: string;
        title: string;
        body: string;
        time: string;
        read: boolean;
    }[];

    const { appearance, updateAppearance } = useAppearance();

    const unread = unreadNotifications as number;

    const [notifOpen, setNotifOpen] = useState(false);
    const [profileOpen, setProfileOpen] = useState(false);

    return (
        <header className="z-10 flex h-14 flex-shrink-0 items-center justify-between border-b border-border bg-card px-6">
            {/* Search */}
            <div className="relative w-72">
                <Search
                    size={15}
                    className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                />
                <input
                    type="text"
                    placeholder="Search orders, products..."
                    className="w-full rounded-lg border border-transparent bg-muted py-2 pr-4 pl-9 text-sm transition-all placeholder:text-muted-foreground focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                />
            </div>

            <div className="flex items-center gap-2">
                {/* Dark Mode Switcher */}
                <div className="mr-2 flex items-center rounded-lg bg-muted p-0.5 text-xs font-medium">
                    <button
                        onClick={() => updateAppearance('light')}
                        className={`rounded-md px-3 py-1.5 transition-all ${appearance === 'light' ? 'bg-white text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                        <Sun size={14} />
                    </button>
                    <button
                        onClick={() => updateAppearance('dark')}
                        className={`rounded-md px-3 py-1.5 transition-all ${appearance === 'dark' ? 'bg-white text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                        <Moon size={14} />
                    </button>
                </div>

                {/* Notifications */}
                <div className="relative">
                    <button
                        onClick={() => {
                            setNotifOpen(!notifOpen);
                            setProfileOpen(false);
                        }}
                        className="relative rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                        <Bell size={18} />
                        {unread > 0 && (
                            <span
                                className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-indigo-500 text-xs font-semibold text-white"
                                style={{ fontSize: '9px' }}
                            >
                                {unread}
                            </span>
                        )}
                    </button>
                    {notifOpen && (
                        <div className="absolute top-10 right-0 z-50 w-80 rounded-xl border border-border bg-card shadow-xl">
                            <div className="flex items-center justify-between border-b border-border px-4 py-3">
                                <span className="text-sm font-semibold text-foreground">
                                    Notifications
                                </span>
                                <button
                                    onClick={() =>
                                        router.post('/notifications/read-all')
                                    }
                                    className="text-xs font-medium text-indigo-600 hover:underline"
                                >
                                    Mark all read
                                </button>
                            </div>
                            <div className="max-h-80 divide-y divide-border overflow-y-auto">
                                {notifs.map((n) => (
                                    <div
                                        key={n.id}
                                        className={`cursor-pointer px-4 py-3 transition-colors hover:bg-muted/50 ${!n.read ? 'bg-indigo-50/50' : ''}`}
                                    >
                                        <div className="flex items-start gap-3">
                                            <div
                                                className={`mt-1.5 h-2 w-2 flex-shrink-0 rounded-full ${!n.read ? 'bg-indigo-500' : 'bg-transparent'}`}
                                            />
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs font-semibold text-foreground">
                                                    {n.title}
                                                </p>
                                                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                                                    {n.body}
                                                </p>
                                                <p className="mt-1 text-xs text-muted-foreground">
                                                    {n.time}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="border-t border-border px-4 py-2.5">
                                <button
                                    onClick={() => {
                                        router.visit('/notifications');
                                        setNotifOpen(false);
                                    }}
                                    className="text-xs font-medium text-indigo-600 hover:underline"
                                >
                                    View all notifications
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Profile */}
                <div className="relative">
                    <button
                        onClick={() => {
                            setProfileOpen(!profileOpen);
                            setNotifOpen(false);
                        }}
                        className="flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted"
                    >
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">
                            {getInitials(user?.name)}
                        </div>
                        <span className="hidden text-sm font-medium text-foreground sm:block">
                            {user?.name}
                        </span>
                        <ChevronDown
                            size={14}
                            className="text-muted-foreground"
                        />
                    </button>
                    {profileOpen && (
                        <div className="absolute top-10 right-0 z-50 w-48 rounded-xl border border-border bg-card py-1.5 shadow-xl">
                            <div className="mb-1 border-b border-border px-3 py-2">
                                <p className="text-xs font-semibold text-foreground">
                                    {user?.name}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {user?.email}
                                </p>
                            </div>
                            {[
                                {
                                    icon: <User size={14} />,
                                    label: 'Profile',
                                    action: () =>
                                        router.visit('/settings/profile'),
                                },
                                {
                                    icon: <Settings size={14} />,
                                    label: 'Settings',
                                    action: () =>
                                        router.visit('/settings/profile'),
                                },
                                {
                                    icon: <LogOut size={14} />,
                                    label: 'Sign out',
                                    action: () => router.post(logout()),
                                },
                            ].map((item) => (
                                <button
                                    key={item.label}
                                    onClick={item.action}
                                    className="mx-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted"
                                    style={{ width: 'calc(100% - 8px)' }}
                                >
                                    <span className="text-muted-foreground">
                                        {item.icon}
                                    </span>{' '}
                                    {item.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
}
