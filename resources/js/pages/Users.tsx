import { router, usePage } from '@inertiajs/react';
import { Mail, Search } from 'lucide-react';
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

const act = (path: string, data: Record<string, string> = {}) =>
    router.post(path, data, { preserveScroll: true });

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
    const button =
        'min-h-11 rounded-md border border-input px-3 text-xs font-medium text-foreground';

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
                        className="w-full rounded-lg border border-border bg-card py-2 pr-4 pl-9 text-sm focus:border-indigo-300 focus:outline-none"
                    />
                </div>
                <select
                    aria-label="Role"
                    value={filters.role}
                    onChange={(e) => change({ role: e.target.value })}
                    className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none"
                >
                    <option value="">All roles</option>
                    <option value="customer">Customers</option>
                    <option value="tailor">Tailors</option>
                </select>
                <select
                    aria-label="Verified or not"
                    value={filters.verified}
                    onChange={(e) => change({ verified: e.target.value })}
                    className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none"
                >
                    <option value="">Verified or not</option>
                    <option value="yes">Verified</option>
                    <option value="no">Not verified</option>
                </select>
            </div>

            <Card className="gap-0 overflow-hidden py-0 pt-[3px]">
                <div className="overflow-x-auto">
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
                                        <span
                                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${user.role === 'tailor' ? 'bg-indigo-50 text-primary' : 'bg-slate-100 text-slate-700'}`}
                                        >
                                            {user.role}
                                        </span>
                                    </td>
                                    <td className="px-5 py-3.5 text-xs">
                                        {user.disabled ? (
                                            <span className="font-medium text-red-600">
                                                Disabled
                                            </span>
                                        ) : user.verified ? (
                                            <span className="text-emerald-600">
                                                Verified
                                            </span>
                                        ) : (
                                            <span className="text-amber-600">
                                                Not verified
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-5 py-3.5 text-xs whitespace-nowrap text-muted-foreground">
                                        {user.joined}
                                    </td>
                                    <td className="px-5 py-3.5">
                                        {!user.isSelf && (
                                            <div className="flex flex-wrap justify-end gap-2">
                                                {!user.verified && (
                                                    <button
                                                        className={button}
                                                        onClick={() =>
                                                            act(
                                                                `/users/${user.id}/verification`,
                                                            )
                                                        }
                                                    >
                                                        <Mail
                                                            size={11}
                                                            className="mr-1 inline"
                                                        />
                                                        Resend verification
                                                    </button>
                                                )}
                                                <button
                                                    className={button}
                                                    onClick={() =>
                                                        confirm(
                                                            user.role ===
                                                                'tailor'
                                                                ? `Make ${user.name} a customer? They will lose access to the tailor pages.`
                                                                : `Make ${user.name} a tailor? They will see every order and payment.`,
                                                        ) &&
                                                        act(
                                                            `/users/${user.id}/role`,
                                                            {
                                                                role:
                                                                    user.role ===
                                                                    'tailor'
                                                                        ? 'customer'
                                                                        : 'tailor',
                                                            },
                                                        )
                                                    }
                                                >
                                                    {user.role === 'tailor'
                                                        ? 'Make customer'
                                                        : 'Make tailor'}
                                                </button>
                                                <button
                                                    className={`${button} ${user.disabled ? '' : 'text-red-600'}`}
                                                    onClick={() =>
                                                        user.disabled
                                                            ? act(
                                                                  `/users/${user.id}/enable`,
                                                              )
                                                            : confirm(
                                                                  `Disable ${user.name}? They will be signed out and cannot sign in.`,
                                                              ) &&
                                                              act(
                                                                  `/users/${user.id}/disable`,
                                                              )
                                                    }
                                                >
                                                    {user.disabled
                                                        ? 'Enable'
                                                        : 'Disable'}
                                                </button>
                                            </div>
                                        )}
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
