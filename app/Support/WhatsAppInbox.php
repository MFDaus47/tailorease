<?php

namespace App\Support;

use App\Models\Message;
use App\Models\Order;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use MongoDB\BSON\Regex;

/**
 * Turns one webhook delivery from the gateway into a customer message on the right order.
 * Anything it cannot place with certainty is dropped, never guessed.
 */
class WhatsAppInbox
{
    private const MAX_BODY = 2000;

    /** @param  array<string, mixed>  $data  The decoded webhook body. */
    public static function receive(array $data): ?Message
    {
        $p = $data['payload'] ?? null;
        $event = is_string($data['event'] ?? null) ? $data['event'] : '?';

        if ($event !== 'message' || ! is_array($p)) {
            return self::drop('not_a_message_event', ['event' => $event]);
        }

        if (! empty($p['fromMe'])) {
            return self::drop('from_me');
        }

        $id = $p['id'] ?? null;
        $from = $p['from'] ?? null;

        if (! is_string($id) || $id === '' || ! is_string($from)) {
            return self::drop('malformed');
        }

        // WhatsApp hides many senders behind an `@lid` id that carries no phone number.
        $isLid = str_ends_with($from, '@lid');

        // Groups and anything else that is not one person's chat are ignored.
        if (! $isLid && ! str_ends_with($from, '@c.us')) {
            return self::drop('not_a_phone_chat', ['from_kind' => substr($from, (int) strrpos($from, '@'))]);
        }

        $body = trim(is_string($p['body'] ?? null) ? $p['body'] : '');

        if ($body === '') {
            if (empty($p['hasMedia'])) {
                return self::drop('empty', ['from' => WhatsApp::mask($from)]);
            }
            $body = '[Attachment sent on WhatsApp]';
        }

        $customer = $isLid ? self::customerForLid($from, $p) : self::customerFor($from);

        if (! $customer) {
            return self::drop(
                $isLid ? 'lid_unresolved' : 'no_single_opted_in_customer',
                ['from' => WhatsApp::mask($from)] + ($isLid ? ['key' => self::describeKey($p)] : []),
            );
        }

        $order = self::orderFor($customer);

        if (! $order) {
            return self::drop('no_order_to_attach_to', ['from' => WhatsApp::mask($from), 'customer' => (string) $customer->id]);
        }

        if (Message::query()->where('wa_id', $id)->exists()) {
            return self::drop('duplicate', ['from' => WhatsApp::mask($from)]);
        }

        $message = Message::create([
            'order_id' => (string) $order->id,
            'user_id' => (string) $customer->id,
            'body' => mb_substr($body, 0, self::MAX_BODY),
            'sender_role' => 'customer',
            'channel' => 'whatsapp',
            'wa_id' => $id,
        ]);

        Log::info('whatsapp.inbound_saved', ['message' => (string) $message->id, 'order' => (string) $order->id, 'from' => WhatsApp::mask($from)]);
        Notifier::toTailors('message', 'New customer message', (string) $message->body, (string) $order->id, mail: true);

        return $message;
    }

    /**
     * Who is behind an `@lid` sender, best evidence first:
     *  1. a customer this sender was paired with before (remembered 180 days);
     *  2. a phone number, from the payload or the gateway's own table, matched like any other sender;
     *  3. else the one customer the shop wrote to on WhatsApp in the last day. This is a guess that
     *     is only made when that customer is unambiguous, and it is remembered once made.
     *
     * Shortcut: step 3 can attach a stranger's first message to that customer if the stranger writes to
     * the shop number within a day of the shop's message. Replace it with an order-number or quoted-reply
     * check before this runs against real customers.
     *
     * @param  array<string, mixed>  $payload
     */
    private static function customerForLid(string $lid, array $payload): ?User
    {
        $ownerKey = 'whatsapp:lid-owner:'.sha1($lid);
        $paired = is_string($id = Cache::get($ownerKey)) ? User::query()->find($id) : null;

        if ($paired && WhatsApp::eligible($paired)) {
            return $paired;
        }

        $phone = self::phoneFromPayload($payload) ?? WhatsApp::phoneForLid($lid);
        $customer = $phone !== null ? self::customerFor($phone) : self::soleRecentCorrespondent();

        if ($customer) {
            Cache::put($ownerKey, (string) $customer->id, now()->addDays(180));
            Log::info('whatsapp.lid_paired', ['customer' => (string) $customer->id, 'by' => $phone !== null ? 'phone' : 'recent_message']);
        }

        return $customer;
    }

    /** The customer if the shop wrote to exactly one person on WhatsApp in the last 24 hours, and they can still be messaged. */
    private static function soleRecentCorrespondent(): ?User
    {
        $orderIds = Message::query()
            ->where('sender_role', 'tailor')
            ->where('channel', 'whatsapp')
            ->where('created_at', '>=', now()->subDay())
            ->pluck('order_id')
            ->unique()
            ->all();

        $customerIds = Order::query()->findMany($orderIds)->pluck('customer_id')->map(fn ($id) => (string) $id)->unique();

        if ($customerIds->count() !== 1) {
            Log::info('whatsapp.lid_pairing_skipped', ['recent_customers' => $customerIds->count()]);

            return null;
        }

        $customer = User::query()->find($customerIds->first());

        return $customer && WhatsApp::eligible($customer) ? $customer : null;
    }

    /**
     * The phone number WhatsApp sometimes attaches to an `@lid` message (`remoteJidAlt` and friends), as `60…@c.us`.
     *
     * @param  array<string, mixed>  $payload
     */
    private static function phoneFromPayload(array $payload): ?string
    {
        $key = $payload['_data']['key'] ?? [];

        foreach (['remoteJidAlt', 'senderPn', 'participantPn'] as $field) {
            $value = is_array($key) ? ($key[$field] ?? null) : null;

            if (is_string($value) && preg_match('/^\d+@(s\.whatsapp\.net|c\.us)$/', $value)) {
                return strstr($value, '@', true).'@c.us';
            }
        }

        return null;
    }

    /**
     * The shape of the message key for the log when a sender cannot be placed: field names with
     * ids and numbers cut down to their suffix, so a log line can show what WhatsApp sent without leaking it.
     *
     * @param  array<string, mixed>  $payload
     * @return array<string, string>
     */
    private static function describeKey(array $payload): array
    {
        $key = $payload['_data']['key'] ?? [];

        return collect(is_array($key) ? $key : [])
            ->map(fn ($value) => is_string($value) && str_contains($value, '@') ? substr($value, (int) strrpos($value, '@')) : get_debug_type($value))
            ->all();
    }

    /** @param  array<string, mixed>  $context */
    private static function drop(string $reason, array $context = []): null
    {
        Log::info('whatsapp.inbound_dropped', ['reason' => $reason, ...$context]);

        return null;
    }

    /** Exactly one opted-in customer whose number ends the same way, or nobody. */
    private static function customerFor(string $from): ?User
    {
        $last = Phone::lastDigits($from);

        if ($last === null) {
            return null;
        }

        $matches = User::query()
            ->where('role', 'customer')
            ->whereNull('deleted_at')
            ->where('phone', 'regex', new Regex($last.'$'))
            ->limit(2)
            ->get();

        $customer = $matches->count() === 1 ? $matches->first() : null;

        return $customer && WhatsApp::eligible($customer) ? $customer : null;
    }

    /** The order the tailor last wrote on, else the customer's latest unfinished order. */
    private static function orderFor(User $customer): ?Order
    {
        $orders = $customer->orders()->get();
        $ids = $orders->map(fn (Order $order) => (string) $order->id)->all();

        $lastChat = Message::query()->whereIn('order_id', $ids)->where('sender_role', 'tailor')->orderByDesc('created_at')->first();

        if ($lastChat) {
            return $orders->first(fn (Order $order) => (string) $order->id === (string) $lastChat->order_id);
        }

        return $orders
            ->reject(fn (Order $order) => in_array((string) $order->status, ['completed', 'rejected', 'cancelled'], true))
            ->sortByDesc('created_at')
            ->first();
    }
}
