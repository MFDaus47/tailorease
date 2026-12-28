import { AlertTriangle, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { checkPlayers, isBlank, realPlayers } from '@/lib/team-list';
import type { Player } from '@/lib/team-list';

/** The team list as the designer left it. It is read here and changed there, so there is one place to type. */
export default function TeamListSummary({
    players,
    codes,
    designed,
    action,
}: {
    players: Player[];
    codes: string[];
    /** The order already has a design. */
    designed: boolean;
    /** The way into the designer. */
    action: ReactNode;
}) {
    const count = realPlayers(players).length;
    const { blocking } = checkPlayers(players, codes);
    const problemRows = new Set(blocking.map((problem) => problem.row));

    if (count === 0) {
        return (
            <div className="flex flex-col items-start gap-3 px-5 py-4">
                <p className="text-sm text-foreground">
                    {designed
                        ? 'Add your players in the designer, under Name & number. Type them in, paste them, or upload an Excel file.'
                        : 'Design the shirt once, then add your players in the designer, under Name & number. Type them in, paste them, or upload an Excel file.'}
                </p>
                {action}
                {!designed && (
                    <p className="text-xs text-muted-foreground">
                        Have a finished print file instead? Upload it under
                        Artwork, and the team list opens here.
                    </p>
                )}
            </div>
        );
    }

    return (
        <div className="space-y-3 px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Users size={15} aria-hidden /> {count}{' '}
                    {count === 1 ? 'player' : 'players'}
                </p>
                {action}
            </div>
            {blocking.length > 0 && (
                <p
                    role="alert"
                    className="flex items-start gap-1.5 text-sm text-destructive"
                >
                    <AlertTriangle
                        size={14}
                        className="mt-0.5 shrink-0"
                        aria-hidden
                    />
                    {blocking.length === 1
                        ? blocking[0].message
                        : `${blocking.length} players need fixing. ${blocking[0].message}`}{' '}
                    Edit the list to fix it.
                </p>
            )}
            <ol
                aria-label="Team list"
                tabIndex={0}
                className="grid max-h-72 gap-x-6 overflow-y-auto rounded-md focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none sm:grid-cols-2"
            >
                {players.map((player, row) =>
                    isBlank(player) ? null : (
                        <li
                            key={row}
                            className="flex items-baseline gap-3 border-b border-border py-2 text-sm text-foreground"
                        >
                            <span className="w-7 shrink-0 text-right font-mono text-muted-foreground">
                                {player.number || '–'}
                            </span>
                            <span className="min-w-0 flex-1 break-words">
                                {player.name || 'No name'}
                            </span>
                            <span
                                className={`shrink-0 font-semibold ${problemRows.has(row) ? 'text-destructive' : ''}`}
                            >
                                {player.size || 'No size'}
                            </span>
                        </li>
                    ),
                )}
            </ol>
        </div>
    );
}
