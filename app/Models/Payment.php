<?php

namespace App\Models;

use Database\Factories\PaymentFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use MongoDB\Laravel\Eloquent\Model;

/**
 * Money a customer says they paid. It counts only once a tailor has verified it.
 *
 * status: pending (waiting for the tailor), verified, or rejected.
 * active_key: "{order}:{kind}" while the payment is pending or verified, null once
 * rejected. A unique index on it means an order can hold one live payment per kind,
 * even when two requests arrive at once.
 */
class Payment extends Model
{
    /** @use HasFactory<PaymentFactory> */
    use HasFactory;

    public const PENDING = 'pending';

    public const VERIFIED = 'verified';

    public const REJECTED = 'rejected';

    protected $fillable = [
        'order_id',
        'kind',
        'method',
        'amount_sen',
        'status',
        'reference',
        'receipt_path',
        'submitted_by',
        'verified_by',
        'verified_at',
        'note',
    ];

    protected $casts = [
        'amount_sen' => 'integer',
        'verified_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::saving(function (Payment $payment): void {
            $payment->active_key = in_array($payment->status, [self::PENDING, self::VERIFIED], true)
                ? $payment->order_id.':'.$payment->kind
                : null;
        });
    }
}
