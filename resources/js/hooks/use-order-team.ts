import { useState } from 'react';
import { draftScope, readDraft, withTeam, writeDraft } from '@/lib/order-draft';
import type { OrderDraft } from '@/lib/order-draft';
import type { Player } from '@/lib/team-list';

export type OrderTeam = {
    /** The products on the order. Each has its own list. */
    lines: { name: string; codes: string[]; players: Player[] | null }[];
    /** Which of them is being filled in. */
    line: number;
    setLine: (line: number) => void;
    /** Null when that product is ordered by quantity. */
    players: Player[] | null;
    codes: string[];
    setPlayers: (players: Player[] | null) => void;
    /** Keeps the waiting order form fresh, so a long design session does not outlive it. */
    keep: () => void;
};

/**
 * The team lists of the order form the customer came from. The form waits in the browser while they design, and
 * every change goes straight into it, so Save and Back both return to a form with the same list. Null when the
 * designer was opened without an order form.
 */
export function useOrderTeam(
    orderId: string | null,
    startLine: number,
): OrderTeam | null {
    const scope = draftScope(orderId);
    const [draft, setDraft] = useState<OrderDraft | null>(() =>
        typeof window === 'undefined' ? null : readDraft(scope),
    );
    const [line, setLine] = useState(startLine);

    // A form kept by an older version of this page does not say which sizes its products have.
    if (!draft || draft.items.some((item) => !item.codes?.length)) {
        return null;
    }

    const at = draft.items[line] ? line : 0;
    const current = draft.items[at];

    if (!current) {
        return null;
    }

    const store = (next: OrderDraft) => {
        writeDraft(scope, next);
        setDraft(next);
    };

    return {
        lines: draft.items.map((item) => ({
            name: item.name ?? 'Product',
            codes: item.codes ?? [],
            players: item.players ?? null,
        })),
        line: at,
        setLine,
        players: current.players ?? null,
        codes: current.codes ?? [],
        setPlayers: (players) => store(withTeam(draft, at, players)),
        keep: () => store({ ...draft, savedAt: Date.now() }),
    };
}
