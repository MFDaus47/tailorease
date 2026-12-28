import { router } from '@inertiajs/react';
import { useState } from 'react';
import { Card } from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { formatMytDate } from '@/lib/datetime';
import { formatRM } from '@/lib/money';
import {
    checkPlayers,
    comparePlayers,
    countSizes,
    realPlayers,
} from '@/lib/team-list';
import type { Player } from '@/lib/team-list';
import TeamListEditor from './TeamListEditor';

type Figures = {
    quantity: number;
    total: number;
    deposit: number;
    deliveryFee: number;
    dueDate: string | null;
};

export type ChangeRequest = {
    id: string;
    status:
        | 'pending'
        | 'awaiting_customer'
        | 'approved'
        | 'rejected'
        | 'declined'
        | 'withdrawn'
        | 'closed';
    reason: string;
    note: string | null;
    sentAt: string;
    answeredAt: string | null;
    lines: Array<{
        product: string;
        before: Record<string, number>;
        after: Record<string, number>;
        /** Both empty when the line has no team list. */
        playersBefore: Player[];
        players: Player[];
    }>;
    before: Figures;
    after: Figures;
};

/** What the form needs. Money is in sen so it adds up exactly as the server does. */
export type Amendable = {
    closesAt: string | null;
    lines: Array<{
        product: string;
        sizes: Array<{ size: string; quantity: number; priceSen: number }>;
        /** The team list. Empty when the line was ordered by quantity. */
        players: Player[];
    }>;
    deliveryFeeSen: number;
    totalSen: number;
    paidSen: number;
};

const OUTCOME: Record<ChangeRequest['status'], string> = {
    pending: 'Waiting for the shop',
    awaiting_customer: 'Waiting for the customer',
    approved: 'Approved',
    rejected: 'Not approved',
    declined: 'New terms declined',
    withdrawn: 'Withdrawn',
    closed: 'Closed with the order',
};

export const isOpen = (request: ChangeRequest) =>
    request.status === 'pending' || request.status === 'awaiting_customer';

const rm = (sen: number) => formatRM(sen / 100);

const difference = (amount: number) =>
    amount === 0
        ? 'no change'
        : `${amount > 0 ? '+' : '−'}${formatRM(Math.abs(amount))}`;

const field =
    'min-h-11 rounded-md border border-input bg-[var(--field)] px-3 text-sm text-foreground';
const primary =
    'min-h-11 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50';

/** Old and new quantities, then what they do to the order. */
function Changes({ request }: { request: ChangeRequest }) {
    const { before, after } = request;

    return (
        <div className="space-y-3 text-sm">
            {request.lines.map((line, index) => {
                const changed = Object.keys(line.after).filter(
                    (size) => (line.before[size] ?? 0) !== line.after[size],
                );

                const team = comparePlayers(line.playersBefore, line.players);

                return changed.length + team.length === 0 ? null : (
                    <div key={index}>
                        <p className="font-medium text-foreground">
                            {line.product}
                        </p>
                        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                            {changed.map((size) => (
                                <li key={size} className="font-mono">
                                    {size}: {line.before[size] ?? 0} →{' '}
                                    <span className="font-semibold">
                                        {line.after[size]}
                                    </span>
                                </li>
                            ))}
                        </ul>
                        {team.length > 0 && (
                            <ul className="mt-1 max-h-60 space-y-0.5 overflow-y-auto">
                                {team.map((change, row) => (
                                    <li key={row}>{change}</li>
                                ))}
                            </ul>
                        )}
                    </div>
                );
            })}
            <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Pieces</dt>
                    <dd className="font-mono">
                        {before.quantity} → {after.quantity}
                    </dd>
                </div>
                <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Total</dt>
                    <dd className="font-mono">
                        {formatRM(before.total)} → {formatRM(after.total)} (
                        {difference(after.total - before.total)})
                    </dd>
                </div>
                {after.deliveryFee !== before.deliveryFee && (
                    <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Delivery fee</dt>
                        <dd className="font-mono">
                            {formatRM(before.deliveryFee)} →{' '}
                            <span className="font-semibold">
                                {formatRM(after.deliveryFee)}
                            </span>
                        </dd>
                    </div>
                )}
                {after.dueDate !== before.dueDate && (
                    <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Due date</dt>
                        <dd className="font-mono">
                            {formatMytDate(before.dueDate)} →{' '}
                            <span className="font-semibold">
                                {formatMytDate(after.dueDate)}
                            </span>
                        </dd>
                    </div>
                )}
            </dl>
        </div>
    );
}

/** The request that is waiting for an answer, with the buttons for whoever can give it. */
export function ChangeRequestPanel({
    request,
    role,
    delivery,
}: {
    request: ChangeRequest;
    role: 'customer' | 'tailor';
    delivery: boolean;
}) {
    const [mode, setMode] = useState<'terms' | 'reject' | null>(null);
    const [dueDate, setDueDate] = useState(request.before.dueDate ?? '');
    const [fee, setFee] = useState(request.before.deliveryFee.toFixed(2));
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const send = (action: string, data: Record<string, string> = {}) => {
        setBusy(true);
        setError(null);
        router.post(`/amendments/${request.id}/${action}`, data, {
            preserveScroll: true,
            onSuccess: () => setMode(null),
            onError: (errors) => setError(Object.values(errors)[0] ?? null),
            onFinish: () => setBusy(false),
        });
    };

    const waitingForCustomer = request.status === 'awaiting_customer';
    const yours = (role === 'tailor') !== waitingForCustomer;
    const heading =
        role === 'tailor'
            ? waitingForCustomer
                ? 'New terms sent. Waiting for the customer'
                : 'The customer asked for a change'
            : waitingForCustomer
              ? 'The shop can do it, with new terms'
              : 'Your change is waiting for the shop';

    return (
        <section
            aria-label="Change request"
            className={`space-y-4 rounded-md border bg-card p-4 ${yours ? 'border-you' : 'border-border'}`}
        >
            <div>
                <h2 className="font-display text-xl font-semibold text-foreground">
                    {heading}
                </h2>
                <p className="text-xs text-muted-foreground">
                    Sent {request.sentAt}. The order stays as it is until this
                    is settled.
                </p>
                <p className="mt-2 text-sm break-words whitespace-pre-wrap text-foreground">
                    “{request.reason}”
                </p>
            </div>

            <Changes request={request} />

            {role === 'tailor' && !waitingForCustomer && mode === 'terms' && (
                <div className="flex flex-wrap items-end gap-3 border-t border-border pt-4">
                    <label className="flex flex-col gap-1 text-sm">
                        New due date
                        <input
                            type="date"
                            value={dueDate}
                            onChange={(e) => setDueDate(e.target.value)}
                            className={field}
                        />
                    </label>
                    {delivery && (
                        <label className="flex flex-col gap-1 text-sm">
                            Delivery fee (RM)
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={fee}
                                onChange={(e) => setFee(e.target.value)}
                                className={`w-32 ${field}`}
                            />
                        </label>
                    )}
                    <button
                        type="button"
                        disabled={
                            busy ||
                            (dueDate === (request.before.dueDate ?? '') &&
                                Number(fee) === request.before.deliveryFee)
                        }
                        onClick={() =>
                            send('approve', {
                                due_date: dueDate,
                                ...(delivery ? { delivery_fee: fee } : {}),
                            })
                        }
                        className={primary}
                    >
                        Send to customer
                    </button>
                    <button
                        type="button"
                        onClick={() => setMode(null)}
                        className="btn-secondary"
                    >
                        Back
                    </button>
                </div>
            )}

            {role === 'tailor' && !waitingForCustomer && mode === 'reject' && (
                <div className="flex flex-wrap items-end gap-3 border-t border-border pt-4">
                    <label className="flex min-w-0 flex-1 basis-60 flex-col gap-1 text-sm">
                        Why not? The customer sees this.
                        <input
                            value={reason}
                            maxLength={255}
                            onChange={(e) => setReason(e.target.value)}
                            className={field}
                        />
                    </label>
                    <button
                        type="button"
                        disabled={busy || reason.trim() === ''}
                        onClick={() =>
                            send('reject', { reason: reason.trim() })
                        }
                        className="min-h-11 rounded-md bg-destructive px-5 text-sm font-semibold text-destructive-foreground disabled:opacity-50"
                    >
                        Reject request
                    </button>
                    <button
                        type="button"
                        onClick={() => setMode(null)}
                        className="btn-secondary"
                    >
                        Back
                    </button>
                </div>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}

            {mode === null && (
                <div className="flex flex-wrap gap-2">
                    {role === 'tailor' && !waitingForCustomer && (
                        <>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => send('approve')}
                                className={primary}
                            >
                                Approve
                            </button>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => setMode('terms')}
                                className="btn-secondary"
                            >
                                Approve with new terms
                            </button>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => setMode('reject')}
                                className="btn-secondary"
                            >
                                Reject
                            </button>
                        </>
                    )}
                    {role === 'tailor' && waitingForCustomer && (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => send('withdraw')}
                            className="btn-secondary"
                        >
                            Take back the new terms
                        </button>
                    )}
                    {role === 'customer' && waitingForCustomer && (
                        <>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => send('accept')}
                                className={primary}
                            >
                                Accept and update my order
                            </button>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => send('decline')}
                                className="btn-secondary"
                            >
                                Decline
                            </button>
                        </>
                    )}
                    {role === 'customer' && !waitingForCustomer && (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => send('withdraw')}
                            className="btn-secondary"
                        >
                            Withdraw request
                        </button>
                    )}
                </div>
            )}
        </section>
    );
}

/** Settled requests, newest first. */
export function ChangeHistory({ requests }: { requests: ChangeRequest[] }) {
    if (requests.length === 0) {
        return null;
    }

    return (
        <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold text-foreground">
                Change requests
            </h3>
            <ul className="divide-y divide-border">
                {requests.map((request) => (
                    <li key={request.id} className="py-3 first:pt-0 last:pb-0">
                        <details>
                            <summary className="min-h-11 cursor-pointer text-sm">
                                <span className="font-medium text-foreground">
                                    {OUTCOME[request.status]}
                                </span>
                                <span className="text-muted-foreground">
                                    {' '}
                                    · {request.before.quantity} to{' '}
                                    {request.after.quantity} pieces ·{' '}
                                    {request.answeredAt ?? request.sentAt}
                                </span>
                                {request.note && (
                                    <span className="block text-muted-foreground">
                                        {request.note}
                                    </span>
                                )}
                            </summary>
                            <div className="mt-2">
                                <Changes request={request} />
                            </div>
                        </details>
                    </li>
                ))}
            </ul>
        </Card>
    );
}

function ChangeForm({
    orderId,
    amendable,
    onDone,
}: {
    orderId: string;
    amendable: Amendable;
    onDone: () => void;
}) {
    // Taken once when the form opens, so the page's refresh never wipes what is being typed.
    const [start] = useState(amendable);
    const [values, setValues] = useState(() =>
        start.lines.map((line) =>
            Object.fromEntries(
                line.sizes.map((s) => [s.size, String(s.quantity)]),
            ),
        ),
    );
    // One team list per line, or null where the line was ordered by quantity.
    const [teams, setTeams] = useState<Array<Player[] | null>>(() =>
        start.lines.map((line) =>
            line.players.length > 0 ? line.players : null,
        ),
    );
    const codesOf = (index: number) =>
        start.lines[index].sizes.map((s) => s.size);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const number = (value: string) => Number(value === '' ? 0 : value);
    const totalSen = start.lines.reduce(
        (sum, line, index) =>
            sum +
            line.sizes.reduce(
                (lineSum, s) =>
                    lineSum + number(values[index][s.size]) * s.priceSen,
                0,
            ),
        start.deliveryFeeSen,
    );
    const changed = start.lines.some(
        (line, index) =>
            line.sizes.some(
                (s) => number(values[index][s.size]) !== s.quantity,
            ) ||
            JSON.stringify(realPlayers(teams[index] ?? [])) !==
                JSON.stringify(realPlayers(line.players)),
    );
    const badList = teams.some(
        (team, index) =>
            team !== null &&
            checkPlayers(team, codesOf(index)).blocking.length > 0,
    );
    const invalid = values.some((sizes) =>
        Object.values(sizes).some(
            (value) =>
                !Number.isInteger(number(value)) ||
                number(value) < 0 ||
                number(value) > 1000,
        ),
    );
    const emptyLine = values.some(
        (sizes) =>
            Object.values(sizes).reduce((sum, v) => sum + number(v), 0) < 1,
    );
    const problem = invalid
        ? 'Use whole numbers from 0 to 1000.'
        : badList
          ? 'Fix the team list first.'
          : emptyLine
            ? 'Keep at least one piece of each product.'
            : totalSen < amendable.paidSen
              ? `The new total cannot be less than the ${rm(amendable.paidSen)} you have paid.`
              : null;

    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        router.post(
            `/orders/${orderId}/amendments`,
            {
                items: values.map((sizes, index) => {
                    const team = teams[index];

                    return team ? { players: realPlayers(team) } : { sizes };
                }),
                reason: reason.trim(),
            },
            {
                // A sent request shows at the top of the page, so go there and let it be seen.
                preserveScroll: 'errors',
                onSuccess: onDone,
                onError: (errors) => setError(Object.values(errors)[0] ?? null),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <form onSubmit={submit} className="space-y-4">
            {start.lines.map((line, index) => (
                <fieldset key={index}>
                    <legend className="mb-2 text-sm font-medium text-foreground">
                        {line.product}
                    </legend>
                    {teams[index] && (
                        <div className="-mx-5">
                            <TeamListEditor
                                players={teams[index]}
                                codes={codesOf(index)}
                                onChange={(players) => {
                                    const counts = countSizes(
                                        players,
                                        codesOf(index),
                                    );
                                    setTeams((current) =>
                                        current.map((team, i) =>
                                            i === index ? players : team,
                                        ),
                                    );
                                    // The total below is worked out from the quantities.
                                    setValues((current) =>
                                        current.map((sizes, i) =>
                                            i === index
                                                ? Object.fromEntries(
                                                      Object.entries(
                                                          counts,
                                                      ).map(([size, count]) => [
                                                          size,
                                                          String(count),
                                                      ]),
                                                  )
                                                : sizes,
                                        ),
                                    );
                                }}
                            />
                        </div>
                    )}
                    <div
                        hidden={teams[index] !== null}
                        className="grid grid-cols-3 gap-2 sm:grid-cols-6"
                    >
                        {line.sizes.map((s) => (
                            <label
                                key={s.size}
                                className="flex flex-col gap-1 text-xs font-medium"
                            >
                                <span>
                                    {s.size}
                                    <span className="font-normal text-muted-foreground">
                                        {' '}
                                        was {s.quantity}
                                    </span>
                                </span>
                                <input
                                    type="number"
                                    inputMode="numeric"
                                    min="0"
                                    max="1000"
                                    value={values[index][s.size]}
                                    onFocus={(e) => e.target.select()}
                                    onChange={(e) =>
                                        setValues((current) =>
                                            current.map((sizes, i) =>
                                                i === index
                                                    ? {
                                                          ...sizes,
                                                          [s.size]:
                                                              e.target.value,
                                                      }
                                                    : sizes,
                                            ),
                                        )
                                    }
                                    className={`w-full ${field}`}
                                />
                            </label>
                        ))}
                    </div>
                </fieldset>
            ))}

            <label className="flex flex-col gap-1 text-sm font-medium">
                Why the change?
                <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    maxLength={500}
                    rows={2}
                    placeholder="For example, two more members joined"
                    className={`resize-none py-2 font-normal ${field}`}
                />
            </label>

            <dl
                aria-live="polite"
                className="space-y-1 rounded-md border border-border p-3 text-sm"
            >
                <div className="flex justify-between">
                    <dt>New total</dt>
                    <dd className="font-mono font-semibold">{rm(totalSen)}</dd>
                </div>
                <div className="flex justify-between text-muted-foreground">
                    <dt>Difference</dt>
                    <dd className="font-mono">
                        {difference((totalSen - start.totalSen) / 100)}
                    </dd>
                </div>
                <div className="flex justify-between text-muted-foreground">
                    <dt>Left to pay after what you have paid</dt>
                    <dd className="font-mono">
                        {rm(Math.max(0, totalSen - amendable.paidSen))}
                    </dd>
                </div>
            </dl>

            {(problem || error) && (
                <p role="alert" className="text-sm text-destructive">
                    {problem ?? error}
                </p>
            )}

            <button
                type="submit"
                disabled={busy || !changed || !!problem || reason.trim() === ''}
                className={`w-full ${primary}`}
            >
                Send request
            </button>
        </form>
    );
}

/** The way in: says how long the customer has, and opens the form. */
export function RequestChange({
    orderId,
    amendable,
}: {
    orderId: string;
    amendable: Amendable;
}) {
    const [open, setOpen] = useState(false);

    return (
        <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <p className="text-sm font-semibold text-foreground">
                    {amendable.lines.some((line) => line.players.length > 0)
                        ? 'Need to change the team list?'
                        : 'Need different quantities?'}
                </p>
                <p className="text-xs text-muted-foreground">
                    {amendable.closesAt
                        ? `You can ask until ${amendable.closesAt}, or until sewing is finished. The shop decides.`
                        : 'Ask the shop to change them. The order changes only if the shop agrees.'}
                </p>
            </div>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="btn-secondary"
            >
                Request a change
            </button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle>Request a change</DialogTitle>
                        <DialogDescription>
                            Enter what you want instead. Prices stay the same as
                            on your order.
                        </DialogDescription>
                    </DialogHeader>
                    <ChangeForm
                        orderId={orderId}
                        amendable={amendable}
                        onDone={() => setOpen(false)}
                    />
                </DialogContent>
            </Dialog>
        </div>
    );
}
