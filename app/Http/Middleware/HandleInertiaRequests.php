<?php

namespace App\Http\Middleware;

use App\Http\Controllers\NotificationController;
use App\Models\AppNotification;
use App\Models\Order;
use App\Models\OrderAmendment;
use App\Models\Payment;
use App\Support\Shop;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();
        $notifications = [];

        if ($user) {
            $notifications = AppNotification::query()
                ->forAudience($user)
                ->orderByDesc('created_at')
                ->limit(8)
                ->get()
                ->map(fn (AppNotification $notification) => NotificationController::present($notification))
                ->all();
        }

        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'auth' => [
                'user' => $user,
            ],
            'shop' => [
                'timezone' => Shop::timezone(),
                'today' => Shop::today()->toDateString(),
                'minLeadDays' => (int) config('tailorease.min_lead_days'),
                'maxLeadDays' => (int) config('tailorease.max_lead_days'),
            ],
            // Controllers flash plain ->with('success', ...) messages; the client shows them as a toast.
            // Always sent, so a polling partial reload clears it instead of replaying the old toast.
            'successMessage' => Inertia::always($request->hasSession() && is_string($m = $request->session()->get('success')) ? $m : null),
            // Sidebar badges for the tailor: what is waiting for a decision.
            'counts' => $user?->role === 'tailor' ? [
                'incoming' => Order::query()->where('status', 'pending')->count(),
                'payments' => Payment::query()->awaitingTailor()->count(),
                'changes' => OrderAmendment::query()->where('status', OrderAmendment::PENDING)->count(),
            ] : null,
            'notifications' => $notifications,
            'unreadNotifications' => $user
                ? AppNotification::query()->forAudience($user)->where('read', false)->count()
                : 0,
        ];
    }
}
