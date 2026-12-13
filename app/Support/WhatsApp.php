<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * The only code that talks to the WhatsApp gateway (WAHA). Nothing here throws: a dead or
 * banned gateway must never break saving a message, it only means the email goes out.
 *
 * Every step logs a `whatsapp.*` line (storage/logs). Lines carry ids, status codes and the
 * last four digits of a number, never the message text or a whole phone number.
 */
class WhatsApp
{
    public static function enabled(): bool
    {
        return (bool) config('whatsapp.enabled');
    }

    /** Why this person cannot be messaged on WhatsApp, or null if they can. */
    public static function ineligibleReason(User $user): ?string
    {
        return match (true) {
            ! self::enabled() => 'bridge_off',
            $user->whatsapp_notifications !== true => 'not_opted_in',
            $user->deleted_at !== null || $user->disabled_at !== null => 'account_inactive',
            Phone::whatsappId($user->phone) === null => 'bad_phone',
            default => null,
        };
    }

    /** Is this person switched on for WhatsApp, reachable, and still an active account? */
    public static function eligible(User $user): bool
    {
        return self::ineligibleReason($user) === null;
    }

    /** `…6789`: enough to tell two numbers apart in a log, not enough to identify anyone. */
    public static function mask(?string $number): string
    {
        return '…'.(Phone::lastDigits($number, 4) ?? '?');
    }

    /**
     * WhatsApp now hides many senders behind an `@lid` id with no phone number in it. This asks the
     * gateway which phone it belongs to (`60…@c.us`) and remembers a hit for a day. Null if unknown.
     * Needs the gateway's NOWEB store; without it the answer is an error and this returns null.
     */
    public static function phoneForLid(string $lid): ?string
    {
        $key = 'whatsapp:lid:'.sha1($lid);

        if (is_string($cached = Cache::get($key))) {
            return $cached;
        }

        try {
            $response = Http::withHeaders(['X-Api-Key' => (string) config('whatsapp.api_key')])
                ->timeout(5)
                ->get(config('whatsapp.url').'/api/'.config('whatsapp.session').'/lids/'.rawurlencode($lid));
        } catch (Throwable $e) {
            Log::warning('whatsapp.lid_lookup_failed', ['error' => $e->getMessage()]);

            return null;
        }

        $pn = $response->successful() ? $response->json('pn') : null;

        Log::info('whatsapp.lid_lookup', ['status' => $response->status(), 'found' => is_string($pn), 'gateway' => $response->successful() ? null : mb_substr($response->body(), 0, 200)]);

        if (! is_string($pn) || ! str_ends_with($pn, '@c.us')) {
            return null;
        }

        Cache::put($key, $pn, now()->addDay());

        return $pn;
    }

    /** True only when the gateway accepted the message. */
    public static function send(string $chatId, string $text): bool
    {
        $to = self::mask($chatId);

        if (! self::enabled()) {
            Log::info('whatsapp.send_skipped', ['to' => $to, 'reason' => 'bridge_off']);

            return false;
        }

        try {
            $response = Http::withHeaders(['X-Api-Key' => (string) config('whatsapp.api_key')])
                ->timeout(5)
                ->post(config('whatsapp.url').'/api/sendText', [
                    'session' => config('whatsapp.session'),
                    'chatId' => $chatId,
                    'text' => $text,
                ]);
        } catch (Throwable $e) {
            Log::warning('whatsapp.send_failed', ['to' => $to, 'error' => $e->getMessage()]);

            return false;
        }

        // The gateway's own error text (for example a stopped session) is what explains a failure.
        $context = ['to' => $to, 'status' => $response->status()];

        if ($response->successful()) {
            Log::info('whatsapp.send', $context);

            return true;
        }

        Log::warning('whatsapp.send_failed', $context + ['gateway' => mb_substr($response->body(), 0, 300)]);

        return false;
    }
}
