<?php

namespace App\Models;

use Database\Factories\MessageFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use MongoDB\Laravel\Eloquent\Model;

/**
 * @property string $id
 * @property string $order_id
 * @property string $user_id
 * @property string $body
 * @property string $sender_role
 * @property string|null $channel 'web' (or absent) or 'whatsapp'
 * @property string|null $wa_id The gateway's message id; unique, so a repeated delivery is dropped
 * @property Carbon|null $created_at
 */
class Message extends Model
{
    /** @use HasFactory<MessageFactory> */
    use HasFactory;

    protected $fillable = [
        'order_id',
        'user_id',
        'body',
        'sender_role',
        'channel',
        'wa_id',
    ];

    /** @return BelongsTo<User, $this> */
    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
