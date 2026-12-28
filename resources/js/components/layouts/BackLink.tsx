import { Link, usePage } from '@inertiajs/react';
import { ChevronLeft } from 'lucide-react';
import { goBack } from '@/lib/go-back';
import { cn } from '@/lib/utils';

/**
 * "Back" to where the person came from. A real link to `fallback`, the page above this one, so it also works in a
 * new tab and when the page was opened straight from a link or a QR code.
 */
export function BackLink({
    fallback,
    compact = false,
    className,
}: {
    fallback: string;
    /** Only the arrow, for a page whose heading stands next to it. */
    compact?: boolean;
    className?: string;
}) {
    const { auth } = usePage().props;

    return (
        <Link
            href={fallback}
            onClick={(event) => {
                // Ctrl, Cmd or Shift opens the fallback in a new tab or window, as with any link.
                if (event.ctrlKey || event.metaKey || event.shiftKey) {
                    return;
                }

                event.preventDefault();
                goBack(fallback, Boolean(auth?.user));
            }}
            className={cn(
                compact
                    ? 'flex size-11 flex-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted'
                    : 'inline-flex min-h-11 items-center gap-1 rounded-full border border-border bg-card py-2 pr-4 pl-2.5 text-sm font-semibold text-foreground hover:bg-muted',
                className,
            )}
        >
            <ChevronLeft size={compact ? 20 : 18} aria-hidden />
            <span className={compact ? 'sr-only' : undefined}>Back</span>
        </Link>
    );
}
