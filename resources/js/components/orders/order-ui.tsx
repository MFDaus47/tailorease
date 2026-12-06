import { usePage } from '@inertiajs/react';
import { formatMytDate } from '@/lib/datetime';
import {
    STATUS_LABEL,
    WHO_CLASS,
    dueInfo,
    waitingOn,
} from '@/lib/order-status';
import type { OrderStatus, Role } from '@/lib/order-status';

/** The status in words, plus who it is waiting on. Colour is a hint; the words carry the meaning. */
export function StatusPill({
    status,
    role,
    showAction = false,
}: {
    status: OrderStatus;
    role: Role;
    showAction?: boolean;
}) {
    const { who, text } = waitingOn(status, role);

    return (
        <span className="inline-flex flex-col items-start gap-0.5">
            <span
                className={`inline-flex items-center rounded-sm px-2 py-0.5 text-xs font-semibold tracking-wide uppercase ${WHO_CLASS[who]}`}
            >
                {STATUS_LABEL[status]}
            </span>
            {showAction && (
                <span className="text-xs text-muted-foreground">{text}</span>
            )}
        </span>
    );
}

/** "12 Dec 2026" with how late or close it is. Shows just the date for finished orders. */
export function DueBadge({
    due,
    status,
}: {
    due: string | null | undefined;
    status: string;
}) {
    const today = (usePage().props as { shop: { today: string } }).shop.today;

    if (!due) {
        return <span className="text-muted-foreground">No date</span>;
    }

    const info = dueInfo(due, status, today);

    return (
        <span className="inline-flex flex-col items-start gap-0.5">
            <span className="font-mono text-sm">{formatMytDate(due)}</span>
            {info && (
                <span
                    className={`rounded-sm px-1.5 py-0.5 text-xs font-medium ${
                        info.tone === 'late'
                            ? WHO_CLASS.late
                            : info.tone === 'soon'
                              ? WHO_CLASS.you
                              : 'text-muted-foreground'
                    }`}
                >
                    {info.label}
                </span>
            )}
        </span>
    );
}
