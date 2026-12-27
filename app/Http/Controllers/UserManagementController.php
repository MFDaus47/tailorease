<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\AuthMail;
use App\Support\OrderFilters;
use App\Support\Shop;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use MongoDB\BSON\Regex;

/**
 * The tailor's list of accounts: find someone, give or take away the tailor role, stop or
 * allow an account to sign in, and resend a verification email. There are only two roles.
 * The shop always keeps at least one tailor who can sign in.
 */
class UserManagementController extends Controller
{
    public function index(Request $request): Response
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'role' => ['nullable', Rule::in(['customer', 'tailor'])],
            'verified' => ['nullable', Rule::in(['yes', 'no'])],
        ]);
        $search = trim((string) ($data['search'] ?? ''));
        $role = (string) ($data['role'] ?? '');
        $verified = (string) ($data['verified'] ?? '');

        $users = User::query()
            ->whereNull('deleted_at')
            ->when($role !== '', fn ($query) => $query->where('role', $role))
            ->when($verified === 'yes', fn ($query) => $query->whereNotNull('email_verified_at'))
            ->when($verified === 'no', fn ($query) => $query->whereNull('email_verified_at'))
            ->when($search !== '', function ($query) use ($search) {
                $pattern = new Regex(preg_quote($search, '/'), 'i');
                $query->where(fn ($match) => $match->where('name', 'regex', $pattern)->orWhere('email', 'regex', $pattern));
            })
            ->orderBy('name')
            ->paginate(OrderFilters::PER_PAGE)
            ->withQueryString();

        return Inertia::render('Users', [
            'users' => $users->getCollection()->map(fn (User $user) => [
                'id' => (string) $user->id,
                'name' => (string) $user->name,
                'email' => (string) $user->email,
                'phone' => $user->phone,
                'organisation' => $user->organisation,
                'role' => (string) $user->role,
                'verified' => $user->email_verified_at !== null,
                'disabled' => $user->isDisabled(),
                'joined' => Shop::format($user->created_at, 'j M Y'),
                'isSelf' => (string) $user->id === (string) $request->user()?->id,
            ])->values()->all(),
            'pagination' => OrderFilters::pageInfo($users),
            'filters' => ['search' => $search, 'role' => $role, 'verified' => $verified],
        ]);
    }

    public function role(Request $request, User $user): RedirectResponse
    {
        $data = $request->validate(['role' => ['required', Rule::in(['customer', 'tailor'])]]);

        if ($refusal = $this->refusal($request, $user, demoting: $user->role === 'tailor' && $data['role'] === 'customer')) {
            return $refusal;
        }

        $user->forceFill(['role' => $data['role']])->save();

        return $this->done($user->name.' is now a '.$data['role'].'.');
    }

    public function disable(Request $request, User $user): RedirectResponse
    {
        if ($refusal = $this->refusal($request, $user, demoting: $user->role === 'tailor')) {
            return $refusal;
        }

        $user->forceFill(['disabled_at' => now(), 'remember_token' => null])->save();

        return $this->done($user->name.' can no longer sign in.');
    }

    public function enable(Request $request, User $user): RedirectResponse
    {
        abort_if($user->isDeleted(), 404);
        $user->forceFill(['disabled_at' => null])->save();

        return $this->done($user->name.' can sign in again.');
    }

    public function verification(Request $request, User $user): RedirectResponse
    {
        abort_if($user->isDeleted(), 404);

        if ($user->hasVerifiedEmail()) {
            return $this->refuse($user->name.' has already verified their email.');
        }

        return AuthMail::sendVerification($user)
            ? $this->done('Verification email sent to '.$user->email.'.')
            : $this->refuse('The mail server is not answering. We will try again in a few minutes.');
    }

    /**
     * Why this change must not happen, as a redirect with a message, or null when it may.
     * You cannot change yourself here (so a slip cannot lock the shop out), and a tailor who
     * is the last able to sign in cannot be removed.
     */
    private function refusal(Request $request, User $user, bool $demoting): ?RedirectResponse
    {
        abort_if($user->isDeleted(), 404);

        if ((string) $user->id === (string) $request->user()?->id) {
            return $this->refuse('You can\'t change your own account here.');
        }

        if ($demoting && ! $user->hasOtherActiveTailor()) {
            return $this->refuse('The shop needs at least one tailor who can sign in.');
        }

        return null;
    }

    private function refuse(string $message): RedirectResponse
    {
        Inertia::flash('toast', ['type' => 'error', 'message' => $message]);

        return back();
    }

    private function done(string $message): RedirectResponse
    {
        Inertia::flash('toast', ['type' => 'success', 'message' => $message]);

        return back();
    }
}
