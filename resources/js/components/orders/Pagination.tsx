import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PageInfo } from '@/lib/list-filters';

export function Pagination({
    info,
    onPage,
    noun = 'orders',
}: {
    info: PageInfo;
    onPage: (page: number) => void;
    noun?: string;
}) {
    if (info.total === 0) {
        return null;
    }

    const button =
        'flex items-center gap-1 min-h-11 rounded-md border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-70';

    return (
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-xs text-muted-foreground">
            <span>
                {info.from}–{info.to} of {info.total} {noun}
            </span>
            <div className="flex items-center gap-2">
                <button
                    className={button}
                    disabled={info.page <= 1}
                    onClick={() => onPage(info.page - 1)}
                >
                    <ChevronLeft size={12} /> Previous
                </button>
                <span>
                    Page {info.page} of {info.lastPage}
                </span>
                <button
                    className={button}
                    disabled={info.page >= info.lastPage}
                    onClick={() => onPage(info.page + 1)}
                >
                    Next <ChevronRight size={12} />
                </button>
            </div>
        </div>
    );
}
