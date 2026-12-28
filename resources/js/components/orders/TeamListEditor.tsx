import {
    AlertTriangle,
    ClipboardPaste,
    Download,
    Eye,
    FileSpreadsheet,
    Plus,
    Trash2,
    X,
} from 'lucide-react';
import { useId, useRef, useState } from 'react';
import {
    MAX_NAME,
    MAX_PLAYERS,
    blankPlayer,
    checkPlayers,
    isBlank,
    playersFromRows,
    realPlayers,
    rowsFromText,
} from '@/lib/team-list';
import type { ParsedList, Player } from '@/lib/team-list';

const TEMPLATE = '/downloads/team-list-template.xlsx';

const field =
    'h-11 w-full min-w-0 rounded-md border border-input bg-[var(--field)] px-2.5 text-sm text-foreground focus:border-ring focus:ring-2 focus:ring-ring/20 focus:outline-none';
const columns =
    'grid grid-cols-[minmax(0,1fr)_3.5rem_4.75rem_2.75rem] items-center gap-2 sm:grid-cols-[2rem_minmax(0,1fr)_5rem_6rem_2.75rem]';

/** The table behind a team order: type players in, paste them, or read them out of an Excel file. */
export default function TeamListEditor({
    players,
    codes,
    onChange,
    onPreview,
    previewing = null,
}: {
    players: Player[];
    /** The sizes this product is sold in. */
    codes: string[];
    onChange: (players: Player[]) => void;
    /** Shows one player's shirt. Left out where there is no shirt to show. */
    onPreview?: (row: number) => void;
    previewing?: number | null;
}) {
    const id = useId();
    const fileInput = useRef<HTMLInputElement>(null);
    const table = useRef<HTMLDivElement>(null);
    const [pasting, setPasting] = useState(false);
    const [pasted, setPasted] = useState('');
    const [reading, setReading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [filled, setFilled] = useState<{
        count: number;
        notes: string[];
        before: Player[];
    } | null>(null);

    const { blocking, warnings } = checkPlayers(players, codes);
    const problemRows = new Set(blocking.map((problem) => problem.row));
    const count = realPlayers(players).length;

    const edit = (row: number, change: Partial<Player>) =>
        onChange(
            players.map((player, index) =>
                index === row ? { ...player, ...change } : player,
            ),
        );

    const add = () => {
        onChange([...players, blankPlayer()]);
        // The new row is there after this render.
        requestAnimationFrame(() => {
            const names =
                table.current?.querySelectorAll<HTMLInputElement>(
                    'input[data-name]',
                );
            names?.[names.length - 1]?.focus();
        });
    };

    const fill = (list: ParsedList, source: string) => {
        if (list.players.length === 0) {
            setError(
                `No players were found in ${source}. It needs a name, a number and a size for each player.`,
            );

            return false;
        }

        setError(null);
        setFilled({
            count: list.players.length,
            notes: list.notes,
            before: players,
        });
        onChange(list.players);

        return true;
    };

    const readFile = async (file: File) => {
        setReading(true);
        setError(null);

        try {
            // Reading Excel is only needed by the few who upload one, so it is not part of the page.
            const rows = /\.(csv|txt|tsv)$/i.test(file.name)
                ? rowsFromText(await file.text())
                : await import('@/lib/xlsx-rows').then(({ readXlsxRows }) =>
                      readXlsxRows(file),
                  );
            fill(playersFromRows(rows, codes), file.name);
        } catch (problem) {
            const known =
                problem instanceof Error &&
                /^This (Excel|file)/.test(problem.message);
            setError(
                known
                    ? (problem as Error).message
                    : `${file.name} could not be read. Use an Excel file (.xlsx) or a CSV file.`,
            );
        } finally {
            setReading(false);
        }
    };

    return (
        <div
            className="space-y-4 px-5 py-4"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files[0];

                if (file) {
                    void readFile(file);
                }
            }}
        >
            <div className="flex flex-wrap gap-2">
                <button
                    type="button"
                    onClick={() => fileInput.current?.click()}
                    disabled={reading}
                    className="btn-secondary"
                >
                    <FileSpreadsheet size={15} aria-hidden />
                    {reading ? 'Reading the file' : 'Upload Excel'}
                </button>
                <button
                    type="button"
                    aria-expanded={pasting}
                    aria-controls={`${id}-paste`}
                    onClick={() => setPasting((open) => !open)}
                    className="btn-secondary"
                >
                    <ClipboardPaste size={15} aria-hidden /> Paste a list
                </button>
                <a
                    href={TEMPLATE}
                    download
                    className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-medium text-primary hover:underline"
                >
                    <Download size={14} aria-hidden /> Get the Excel template
                </a>
                <input
                    ref={fileInput}
                    type="file"
                    accept=".xlsx,.xlsm,.csv,.tsv,.txt"
                    aria-label="Excel or CSV file with the team list"
                    className="sr-only"
                    tabIndex={-1}
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        // Cleared so that choosing the same file again, after fixing it, is noticed.
                        event.target.value = '';

                        if (file) {
                            void readFile(file);
                        }
                    }}
                />
            </div>

            {pasting && (
                <div id={`${id}-paste`} className="space-y-2">
                    <label
                        htmlFor={`${id}-text`}
                        className="text-xs text-muted-foreground"
                    >
                        Copy the rows from Excel or WhatsApp. One player on each
                        line: name, number, size.
                    </label>
                    <textarea
                        id={`${id}-text`}
                        value={pasted}
                        onChange={(event) => setPasted(event.target.value)}
                        rows={5}
                        placeholder={'Aiman, 7, M\nDanish, 10, L'}
                        className="w-full rounded-md border border-input bg-[var(--field)] px-3 py-2.5 font-mono text-sm focus:border-ring focus:outline-none"
                    />
                    <button
                        type="button"
                        disabled={pasted.trim() === ''}
                        onClick={() => {
                            const list = playersFromRows(
                                rowsFromText(pasted),
                                codes,
                            );

                            if (fill(list, 'the text')) {
                                setPasted('');
                                setPasting(false);
                            }
                        }}
                        className="min-h-11 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                    >
                        Fill the list
                    </button>
                </div>
            )}

            {error && (
                <p role="alert" className="text-sm text-destructive">
                    {error}
                </p>
            )}

            {filled && (
                <div
                    role="status"
                    className="flex items-start gap-3 rounded-md border border-border bg-muted px-3 py-2.5 text-sm text-foreground"
                >
                    <div className="min-w-0 flex-1">
                        <p>
                            {filled.count}{' '}
                            {filled.count === 1 ? 'player' : 'players'} added.
                            Check the names before you order.
                        </p>
                        {filled.notes.length > 0 && (
                            <ul className="mt-1 list-disc pl-4 text-xs">
                                {filled.notes.slice(0, 8).map((note, index) => (
                                    <li key={index}>{note}</li>
                                ))}
                                {filled.notes.length > 8 && (
                                    <li>and {filled.notes.length - 8} more</li>
                                )}
                            </ul>
                        )}
                        {!filled.before.every(isBlank) && (
                            <button
                                type="button"
                                onClick={() => {
                                    onChange(filled.before);
                                    setFilled(null);
                                }}
                                className="mt-1 text-xs font-semibold underline"
                            >
                                Bring back the list I had before
                            </button>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={() => setFilled(null)}
                        aria-label="Dismiss"
                        className="rounded p-1 hover:bg-secondary"
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            {players.length > 0 && (
                <div ref={table} role="group" aria-label="Team list">
                    <div
                        aria-hidden
                        className={`${columns} pb-1.5 text-xs font-medium text-muted-foreground`}
                    >
                        <span className="hidden sm:block" />
                        <span>Name on shirt</span>
                        <span>No.</span>
                        <span>Size</span>
                        <span />
                    </div>
                    <ol className="space-y-2">
                        {players.map((player, row) => (
                            <li key={row} className={columns}>
                                {onPreview && !isBlank(player) ? (
                                    <button
                                        type="button"
                                        onClick={() => onPreview(row)}
                                        aria-pressed={previewing === row}
                                        aria-label={`Show the shirt of player ${row + 1}`}
                                        className={`hidden h-8 w-8 items-center justify-center rounded-md sm:flex ${previewing === row ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
                                    >
                                        <Eye size={15} />
                                    </button>
                                ) : (
                                    <span className="hidden text-center font-mono text-xs text-muted-foreground sm:block">
                                        {row + 1}
                                    </span>
                                )}
                                <input
                                    data-name
                                    value={player.name}
                                    maxLength={MAX_NAME}
                                    onChange={(event) =>
                                        edit(row, { name: event.target.value })
                                    }
                                    aria-label={`Player ${row + 1} name`}
                                    placeholder="Name"
                                    autoComplete="off"
                                    className={field}
                                />
                                <input
                                    value={player.number}
                                    inputMode="numeric"
                                    maxLength={3}
                                    onChange={(event) =>
                                        edit(row, {
                                            number: event.target.value.replace(
                                                /\D/g,
                                                '',
                                            ),
                                        })
                                    }
                                    aria-label={`Player ${row + 1} number`}
                                    placeholder="0"
                                    autoComplete="off"
                                    className={`${field} text-center font-mono`}
                                />
                                <select
                                    value={player.size}
                                    onChange={(event) =>
                                        edit(row, { size: event.target.value })
                                    }
                                    onKeyDown={(event) => {
                                        if (
                                            event.key === 'Enter' &&
                                            row === players.length - 1
                                        ) {
                                            event.preventDefault();
                                            add();
                                        }
                                    }}
                                    aria-label={`Player ${row + 1} size`}
                                    aria-invalid={problemRows.has(row)}
                                    className={`${field} aria-invalid:border-destructive`}
                                >
                                    <option value="">Size</option>
                                    {codes.map((code) => (
                                        <option key={code}>{code}</option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    onClick={() =>
                                        onChange(
                                            players.filter(
                                                (_, index) => index !== row,
                                            ),
                                        )
                                    }
                                    aria-label={`Remove player ${row + 1}`}
                                    className="flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                >
                                    <Trash2 size={15} />
                                </button>
                            </li>
                        ))}
                    </ol>
                </div>
            )}

            <button
                type="button"
                onClick={add}
                disabled={players.length >= MAX_PLAYERS}
                className="btn-secondary"
            >
                <Plus size={15} aria-hidden /> Add a player
            </button>

            {count > 0 && blocking.length + warnings.length > 0 && (
                <div
                    aria-live="polite"
                    className="rounded-md border border-border bg-muted px-3 py-2.5 text-sm"
                >
                    <Problems
                        title="Fix these before you order"
                        problems={blocking.map((problem) => problem.message)}
                        className="text-destructive"
                    />
                    <Problems
                        title="Worth a second look"
                        problems={warnings.map((problem) => problem.message)}
                        className="text-foreground"
                    />
                </div>
            )}
        </div>
    );
}

function Problems({
    title,
    problems,
    className,
}: {
    title: string;
    problems: string[];
    className: string;
}) {
    return problems.length === 0 ? null : (
        <div className={`[&+&]:mt-2 ${className}`}>
            <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle size={14} aria-hidden /> {title}
            </p>
            <ul className="mt-1 list-disc pl-5 text-xs">
                {problems.slice(0, 6).map((problem, index) => (
                    <li key={index}>{problem}</li>
                ))}
                {problems.length > 6 && <li>and {problems.length - 6} more</li>}
            </ul>
        </div>
    );
}
