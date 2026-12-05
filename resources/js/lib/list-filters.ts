import { router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

export type OrderListFilters = {
    search: string;
    status: string;
    from: string;
    to: string;
    due_before: string;
};

export type PageInfo = {
    page: number;
    lastPage: number;
    total: number;
    perPage: number;
    from: number;
    to: number;
};

/** The query string for a list: only the filters that are set, plus the page. */
export function listQuery(
    filters: Partial<OrderListFilters>,
    page?: number,
): Record<string, string> {
    const query: Record<string, string> = {};

    for (const [key, value] of Object.entries(filters)) {
        if (value && value.trim() !== '') {
            query[key] = value.trim();
        }
    }

    if (page && page > 1) {
        query.page = String(page);
    }

    return query;
}

/**
 * Filters that live in the URL. Typing in the search box waits a moment before it asks the
 * server; every other change goes straight away and returns to page 1.
 */
export function useListFilters(url: string, server: OrderListFilters) {
    const [filters, setFilters] = useState<OrderListFilters>(server);
    const latest = useRef(server);

    useEffect(() => {
        latest.current = server;
    }, [server]);

    const visit = (next: OrderListFilters, page?: number) =>
        router.get(url, listQuery(next, page), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });

    useEffect(() => {
        if (filters.search === latest.current.search) {
            return;
        }

        const timer = setTimeout(() => visit(filters), 300);

        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters.search]);

    const change = (patch: Partial<OrderListFilters>) => {
        const next = { ...filters, ...patch };
        setFilters(next);

        if (!('search' in patch)) {
            visit(next);
        }
    };

    const goToPage = (page: number) => visit(filters, page);

    return { filters, change, goToPage };
}
