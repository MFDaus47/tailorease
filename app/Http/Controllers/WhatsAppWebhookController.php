<?php

namespace App\Http\Controllers;

use App\Support\WhatsAppInbox;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * The gateway calls this itself, so it has no login and no CSRF token. A shared secret in the
 * URL is the only gate; with no secret configured the endpoint is closed.
 */
class WhatsAppWebhookController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $secret = (string) config('whatsapp.webhook_secret');
        $token = $request->query('token');

        if ($secret === '' || ! is_string($token) || ! hash_equals($secret, $token)) {
            Log::warning('whatsapp.webhook_refused', ['reason' => $secret === '' ? 'no_secret_configured' : 'token_mismatch']);

            abort(403);
        }

        $data = $request->json()->all();
        Log::info('whatsapp.webhook', ['event' => is_string($data['event'] ?? null) ? $data['event'] : '?']);

        try {
            WhatsAppInbox::receive($data);
        } catch (Throwable $e) {
            // Also covers a duplicate delivery racing past the exists() check: the unique index refuses it.
            Log::warning('whatsapp.webhook_failed', ['error' => $e->getMessage()]);
        }

        return response()->noContent();
    }
}
