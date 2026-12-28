import { Download } from 'lucide-react';
import { useRef, useState } from 'react';
import { Card } from '@/components/ui/card';
import type { Player } from '@/lib/team-list';
import { packZip } from '@/lib/zip';
import players from '@/routes/orders/players';

/** Files in one zip. A print file can be 8 MB, and a zip is built in the browser's memory. */
const PER_ZIP = 40;

type Item = { product_name?: string; players?: Player[] | null };

/** The server names each file after its player. */
function fileNameOf(response: Response, fallback: string): string {
    return (
        response.headers
            .get('Content-Disposition')
            ?.match(/filename="?([^";]+)/)?.[1] ?? fallback
    );
}

function save(blob: Blob, name: string) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    // Long enough for the browser to have started the download.
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** The team list on an order, with a print file for each player when the shop is looking. */
export default function TeamListCard({
    orderId,
    reference,
    items,
    printable,
}: {
    orderId: string;
    reference: string;
    items: Item[];
    printable: boolean;
}) {
    const [progress, setProgress] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const stop = useRef<AbortController | null>(null);
    const teams = items.flatMap((item, line) =>
        item.players?.length
            ? [{ line, product: item.product_name, list: item.players }]
            : [],
    );

    if (teams.length === 0) {
        return null;
    }

    const urlOf = (line: number, player: number) =>
        players.ai.url({ order: orderId, line, player });

    // One file at a time: each takes the server a moment, and all at once would run past its time limit.
    const downloadAll = async () => {
        const jobs = teams.flatMap(({ line, list }) =>
            list.map((player, row) => ({ line, row, player })),
        );
        const controller = new AbortController();
        stop.current = controller;
        setError(null);

        try {
            let files: { name: string; bytes: Uint8Array }[] = [];
            let part = 0;

            for (const [index, { line, row, player }] of jobs.entries()) {
                setProgress(`Making ${index + 1} of ${jobs.length}`);
                const response = await fetch(urlOf(line, row), {
                    signal: controller.signal,
                });

                // A refusal comes back as a page, not as a file.
                if (
                    !response.ok ||
                    !response.headers
                        .get('Content-Type')
                        ?.startsWith('application/octet-stream')
                ) {
                    throw new Error(
                        response.status === 429
                            ? 'Too many files in a short time. Wait a minute and try again.'
                            : `The print file of ${player.name || `number ${player.number}`} could not be made. Download it on its own to see why.`,
                    );
                }

                files.push({
                    name: fileNameOf(response, `${line}-${row}.ai`),
                    bytes: new Uint8Array(await response.arrayBuffer()),
                });

                if (files.length === PER_ZIP || index === jobs.length - 1) {
                    part += 1;
                    save(
                        packZip(files),
                        `${reference}-team-print-files${jobs.length > PER_ZIP ? `-${part}` : ''}.zip`,
                    );
                    files = [];
                }
            }
        } catch (problem) {
            if (!controller.signal.aborted) {
                setError(
                    problem instanceof Error
                        ? problem.message
                        : 'The files could not be made.',
                );
            }
        } finally {
            setProgress(null);
        }
    };

    return (
        <Card className="gap-0 p-4">
            <h3 className="mb-3 text-sm font-semibold text-foreground">
                Team list
            </h3>
            {teams.map(({ line, product, list }) => (
                <div key={line} className="mb-3">
                    <p className="mb-1 text-xs text-muted-foreground">
                        {product}, {list.length}{' '}
                        {list.length === 1 ? 'player' : 'players'}
                    </p>
                    <div className="max-h-96 overflow-y-auto">
                        <table className="w-full text-sm">
                            <thead className="text-left text-xs text-muted-foreground">
                                <tr>
                                    <th className="py-1.5 pr-2 font-medium">
                                        No.
                                    </th>
                                    <th className="py-1.5 pr-2 font-medium">
                                        Name
                                    </th>
                                    <th className="py-1.5 pr-2 font-medium">
                                        Size
                                    </th>
                                    {printable && (
                                        <th className="py-1.5">
                                            <span className="sr-only">
                                                Print file
                                            </span>
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {list.map((player, row) => (
                                    <tr key={row}>
                                        <td className="py-1.5 pr-2 font-mono">
                                            {player.number || '–'}
                                        </td>
                                        <td className="py-1.5 pr-2 break-words text-foreground">
                                            {player.name || '–'}
                                        </td>
                                        <td className="py-1.5 pr-2 font-mono">
                                            {player.size}
                                        </td>
                                        {printable && (
                                            <td className="text-right">
                                                <a
                                                    href={urlOf(line, row)}
                                                    aria-label={`Download the print file of ${player.name || `number ${player.number}`}`}
                                                    className="inline-flex min-h-9 items-center gap-1 px-1 text-xs font-medium text-primary hover:underline pointer-coarse:min-h-11"
                                                >
                                                    <Download
                                                        size={13}
                                                        aria-hidden
                                                    />{' '}
                                                    .ai
                                                </a>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            ))}
            {printable && (
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => void downloadAll()}
                        disabled={progress !== null}
                        className="btn-secondary"
                    >
                        <Download size={15} aria-hidden />
                        <span aria-live="polite">
                            {progress ?? 'Download all print files'}
                        </span>
                    </button>
                    {progress && (
                        <button
                            type="button"
                            onClick={() => stop.current?.abort()}
                            className="min-h-11 px-2 text-sm text-muted-foreground underline"
                        >
                            Stop
                        </button>
                    )}
                </div>
            )}
            {error && (
                <p role="alert" className="mt-2 text-sm text-destructive">
                    {error}
                </p>
            )}
        </Card>
    );
}
