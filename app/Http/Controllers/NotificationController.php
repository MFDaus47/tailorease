<?php

namespace App\Http\Controllers;

use App\Models\AppNotification;
use App\Support\OrderFilters;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class NotificationController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        abort_unless($user !== null, 401);

        $notifications = AppNotification::query()
            ->forAudience($user)
            ->orderByDesc('created_at')
            ->paginate(OrderFilters::PER_PAGE);

        return Inertia::render('Notifications', [
            'notifications' => $notifications->getCollection()->map(fn (AppNotification $notification) => self::present($notification))->values()->all(),
            'pagination' => OrderFilters::pageInfo($notifications),
        ]);
    }

    public function read(Request $request, AppNotification $notification): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 401);
        Gate::authorize('update', $notification);
        $notification->update(['read' => true]);

        if ($notification->order_id) {
            return redirect()->route('order-tracking', $notification->order_id);
        }

        return back();
    }

    public function readAll(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 401);

        AppNotification::query()
            ->forAudience($user)
            ->where('read', false)
            ->update(['read' => true]);

        return back();
    }

    /**
     * @return array<string, mixed>
     */
    public static function present(AppNotification $notification): array
    {
        return [
            'id' => (string) $notification->id,
            'type' => (string) $notification->type,
            'title' => (string) $notification->title,
            'body' => (string) $notification->body,
            'read' => (bool) $notification->read,
            'orderId' => $notification->order_id ? (string) $notification->order_id : null,
            'time' => $notification->created_at?->diffForHumans() ?? '',
        ];
    }
}
