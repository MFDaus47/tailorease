<?php

namespace App\Models;

use Database\Factories\PaymentFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Support\Carbon;
use MongoDB\Laravel\Eloquent\Model;

/**
 * Money a customer says they paid. It counts only once a tailor has verified it.
 *
 * status: pending (waiting for the tailor, or for CHIP when method is chip), verified, or rejected.
 * active_key: "{order}:{kind}" while the payment is pending or verified, null once
 * rejected. A unique index on it means an order can hold one live payment per kind,
 * even when two requests arrive at once.
 *
 * @property string $id
 * @property string $order_id
 * @property string $kind
 * @property string $method
 * @property int $amount_sen
 * @property string $status
 * @property string|null $reference
 * @property string|null $receipt_path
 * @property string|null $submitted_by
 * @property string|null $verified_by
 * @property Carbon|null $verified_at
 * @property string|null $receipt_number
 * @property string|null $note
 * @property string|null $active_key
 * @property string|null $chip_purchase_id
 * @property string|null $chip_checkout_url
 * @property Carbon|null $created_at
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
        'chip_purchase_id',
        'chip_checkout_url',
    ];

    protected $casts = [
        'amount_sen' => 'integer',
        'verified_at' => 'datetime',
    ];

    /**
     * Payments a tailor has to check. A CHIP payment is confirmed by CHIP, so it never waits for one.
     *
     * @param  Builder<Payment>  $query
     * @return Builder<Payment>
     */
    public function scopeAwaitingTailor(Builder $query): Builder
    {
        return $query->where('status', self::PENDING)->where('method', '!=', 'chip');
    }

    protected static function booted(): void
    {
        static::saving(function (Payment $payment): void {
            $payment->active_key = in_array($payment->status, [self::PENDING, self::VERIFIED], true)
                ? $payment->order_id.':'.$payment->kind
                : null;
        });
    }
}
