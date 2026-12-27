import { router, usePage } from '@inertiajs/react';
import { Mail, Search } from 'lucide-react';
import { useState } from 'react';
import { Pagination } from '@/components/orders/Pagination';
import { Card } from '@/components/ui/card';
import type { PageInfo } from '@/lib/list-filters';
import { useListFilters } from '@/lib/list-filters';

type UserRow = {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    organisation: string | null;
    role: 'customer' | 'tailor';
    verified: boolean;
    disabled: boolean;
    joined: string;
    isSelf: boolean;
};

type UsersProps = {
    users: UserRow[];
    pagination: PageInfo;
    filters: { search: string; role: string; verified: string };
};

function RolePill({ role }: { role: UserRow['role'] }) {
    return (
        <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${role === 'tailor' ? 'bg-primary/10 text-primary' : 'bg-secondary text-secondary-foreground'}`}
        >
            {role}
        </span>
    );
}

function AccountStatus({ user }: { user: UserRow }) {
    if (user.disabled) {
        return <span className="font-medium text-late">Disabled</span>;
    }

    return user.verified ? (
        <span className="text-done">Verified</span>
    ) : (
        <span className="text-you">Not verified</span>
    );
}

/** What the tailor can do to an account. Changing your own is refused by the server, so it is not offered. */
function UserActions({
    user,
    busy,
    act,
}: {
    user: UserRow;
    busy: boolean;
    act: (path: string, data?: Record<string, string>) => void;
}) {
    if (user.isSelf) {
        return null;
    }

    const promote = user.role !== 'tailor';

    return (
        <div className="flex flex-wrap gap-2 md:justify-end">
            {!user.verified && (
                <button
                    className="btn-secondary"
                    disabled={busy}
                    onClick={() => act(`/users/${user.id}/verification`)}
                >
                    <Mail size={14} aria-hidden /> Resend verification
                </button>
            )}
            <button
                className="btn-secondary"
                disabled={busy}
                onClick={() =>
                    confirm(
                        promote
                            ? `Make ${user.name} a tailor? They will see every order and payment.`
                            : `Make ${user.name} a customer? They will lose access to the tailor pages.`,
                    ) &&
                    act(`/users/${user.id}/role`, {
                        role: promote ? 'tailor' : 'customer',
                    })
                }
            >
                {promote ? 'Make tailor' : 'Make customer'}
            </button>
            <button
                className={`btn-secondary ${user.disabled ? '' : 'text-late'}`}
                disabled={busy}
                onClick={() =>
                    user.disabled
                        ? act(`/users/${user.id}/enable`)
                        : confirm(
                              `Disable ${user.name}? They will be signed out and cannot sign in.`,
                          ) && act(`/users/${user.id}/disable`)
                }
            >
                {user.disabled ? 'Enable' : 'Disable'}
            </button>
        </div>
    );
}

export default function Users() {
    const {
        users,
        pagination,
        filters: serverFilters,
    } = usePage<UsersProps>().props;
    const { filters, change, goToPage } = useListFilters(
        '/users',
        serverFilters,
    );
    const [busy, setBusy] = useState(false);

    const act = (path: string, data: Record<string, string> = {}) =>
        router.post(path, data, {
            preserveScroll: true,
            onStart: () => setBusy(true),
            onFinish: () => setBusy(false),
        });

    return (
        <div className="space-y-5">
            <div>
                <h1 className="page-title">Users</h1>
                <p className="mt-0.5 text-sm text-muted-foreground">
                    {pagination.total} accounts. A disabled account cannot sign
                    in; the shop always keeps one tailor who can.
                </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
                <div className="relative max-w-sm min-w-48 flex-1">
                    <Search
                        size={14}
                        className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                        value={filters.search}
                        onChange={(e) => change({ search: e.target.value })}
                        aria-label="Search by name or email"
                        placeholder="Search name or email"
                        className="min-h-11 w-full rounded-lg border border-border bg-card py-2 pr-4 pl-9 text-sm focus:border-ring focus:outline-none"
                    />
                </div>
                <select
                    aria-label="Role"
                    value={filters.role}
                    onChange={(e) => change({ role: e.target.value })}
                    className="min-h-11 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none"
                >
                    <option value="">All roles</option>
                    <option value="customer">Customers</option>
                    <option value="tailor">Tailors</option>
                </select>
                <select
                    aria-label="Verified or not"
                    value={filters.verified}
                    onChange={(e) => change({ verified: e.target.value })}
                    className="min-h-11 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none"
                >
                    <option value="">Verified or not</option>
                    <option value="yes">Verified</option>
                    <option value="no">Not verified</option>
                </select>
            </div>

            <Card className="gap-0 overflow-hidden py-0 pt-[3px]">
                {/* On a phone each account is a card, so its buttons are never off the side of the screen. */}
                <ul className="divide-y divide-border md:hidden">
                    {users.map((user) => (
                        <li key={user.id} className="space-y-3 p-4">
                            <div className={user.disabled ? 'opacity-60' : ''}>
                                <p className="font-semibold break-words text-foreground">
                                    {user.name}
                                    {user.isSelf && (
                                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                                            (you)
                                        </span>
                                    )}
                                </p>
                                {user.organisation && (
                                    <p className="text-xs text-muted-foreground">
                                        {user.organisation}
                                    </p>
                                )}
                                <p className="mt-1 text-sm break-all text-muted-foreground">
                                    {user.email}
                                </p>
                                {user.phone && (
                                    <p className="text-sm text-muted-foreground">
                                        {user.phone}
                                    </p>
                                )}
                                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                    <RolePill role={user.role} />
                                    <AccountStatus user={user} />
                                    <span>Joined {user.joined}</span>
                                </p>
                            </div>
                            <UserActions user={user} busy={busy} act={act} />
                        </li>
                    ))}
                </ul>
                <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border">
                                {[
                                    'Name',
                                    'Contact',
                                    'Role',
                                    'Status',
                                    'Joined',
                                    '',
                                ].map((header) => (
                                    <th
                                        key={header}
                                        className="px-5 py-3 text-left text-xs font-semibold tracking-wide whitespace-nowrap text-muted-foreground uppercase"
                                    >
                                        {header}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {users.map((user) => (
                                <tr
                                    key={user.id}
                                    className={
                                        user.disabled ? 'opacity-60' : ''
                                    }
                                >
                                    <td className="px-5 py-3.5">
                                        <p className="font-medium text-foreground">
                                            {user.name}
                                            {user.isSelf && (
                                                <span className="ml-2 text-xs text-muted-foreground">
                                                    (you)
                                                </span>
                                            )}
                                        </p>
                                        {user.organisation && (
                                            <p className="text-xs text-muted-foreground">
                                                {user.organisation}
                                            </p>
                                        )}
                                    </td>
                                    <td className="px-5 py-3.5 text-xs text-muted-foreground">
                                        <p>{user.email}</p>
                                        <p>{user.phone ?? '—'}</p>
                                    </td>
                                    <td className="px-5 py-3.5">
                                        <RolePill role={user.role} />
                                    </td>
                                    <td className="px-5 py-3.5 text-xs">
                                        <AccountStatus user={user} />
                                    </td>
                                    <td className="px-5 py-3.5 text-xs whitespace-nowrap text-muted-foreground">
                                        {user.joined}
                                    </td>
                                    <td className="px-5 py-3.5">
                                        <UserActions
                                            user={user}
                                            busy={busy}
                                            act={act}
                                        />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                {users.length === 0 && (
                    <p className="py-12 text-center text-sm text-muted-foreground">
                        No users match.
                    </p>
                )}
                <Pagination
                    info={pagination}
                    onPage={goToPage}
                    noun="accounts"
                />
            </Card>
        </div>
    );
}
