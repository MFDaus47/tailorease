import { router, usePage } from '@inertiajs/react';
import { Package, CreditCard, MessageSquare } from 'lucide-react';
import { Pagination } from '@/components/orders/Pagination';
import type { PageInfo } from '@/lib/list-filters';

type Notice = {
    id: string;
    type: string;
    title: string;
    body: string;
    read: boolean;
    time: string;
    orderId: string | null;
};

export default function Notifications({
    notifications = [],
    pagination,
}: {
    notifications?: Notice[];
    pagination: PageInfo;
}) {
    const page = usePage<{
        notifications?: Notice[];
        unreadNotifications: number;
    }>();
    const items = notifications.length
        ? notifications
        : (page.props.notifications ?? []);

    return (
        <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="font-display text-[clamp(2.6rem,6vw,4.6rem)] leading-[1] font-bold tracking-tight">
                        Notifications
                    </h1>
                    <p className="mt-4 text-lg text-muted-foreground">
                        {page.props.unreadNotifications === 0
                            ? 'You are up to date.'
                            : `${page.props.unreadNotifications} unread`}
                    </p>
                </div>
                <button
                    onClick={() => router.post('/notifications/read-all')}
                    className="btn-secondary"
                >
                    Mark all read
                </button>
            </div>
            <div className="divide-line/40 border-line/40 divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
                {items.length === 0 && (
                    <p className="px-5 py-6 text-sm text-muted-foreground">
                        No notifications yet.
                    </p>
                )}
                {items.map((item) => (
                    <button
                        key={item.id}
                        onClick={() =>
                            router.post(`/notifications/${item.id}/read`)
                        }
                        className={`flex w-full items-start gap-4 px-5 py-4 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 ${!item.read ? 'bg-you-bg/50' : ''}`}
                    >
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-foreground">
                            {item.type === 'payment' ? (
                                <CreditCard size={16} />
                            ) : item.type === 'message' ? (
                                <MessageSquare size={16} />
                            ) : (
                                <Package size={16} />
                            )}
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-3">
                                <p className="text-sm font-semibold text-foreground">
                                    {item.title}
                                </p>
                                <span className="text-xs whitespace-nowrap text-muted-foreground">
                                    {item.time}
                                </span>
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                {item.body}
                            </p>
                            {item.orderId && (
                                <p className="mt-1 text-xs font-semibold text-primary">
                                    View order
                                </p>
                            )}
                        </div>
                    </button>
                ))}
            </div>
            <Pagination
                info={pagination}
                noun="notifications"
                onPage={(next) =>
                    router.get(
                        '/notifications',
                        next > 1 ? { page: String(next) } : {},
                        { preserveScroll: true },
                    )
                }
            />
        </div>
    );
}
