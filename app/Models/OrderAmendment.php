<?php

namespace App\Models;

use Illuminate\Support\Carbon;
use MongoDB\Laravel\Eloquent\Model;

/**
 * One request to change the quantities on an order. The order itself does not change
 * until the request is approved.
 *
 * @property string $id
 * @property string $order_id
 * @property string $requested_by
 * @property string $reason
 * @property string $status
 * @property mixed $sizes The requested quantities, one `{size: quantity}` per order line.
 * @property mixed $lines `{product_name, before, after}` per order line, for showing.
 * @property mixed $before Order figures when the request was sent.
 * @property mixed $after Order figures with the request applied.
 * @property mixed $proposed New terms from the tailor: `{due_date, delivery_fee_sen}`.
 * @property string|null $decided_by
 * @property Carbon|null $decided_at
 * @property string|null $decision_note
 * @property Carbon|null $created_at
 */
class OrderAmendment extends Model
{
    public const PENDING = 'pending';

    public const AWAITING_CUSTOMER = 'awaiting_customer';

    public const APPROVED = 'approved';

    public const REJECTED = 'rejected';

    public const DECLINED = 'declined';

    public const WITHDRAWN = 'withdrawn';

    public const CLOSED = 'closed';

    /** A request still waiting for someone. */
    public const OPEN = [self::PENDING, self::AWAITING_CUSTOMER];

    protected $table = 'order_amendments';

    protected $fillable = [
        'order_id', 'requested_by', 'reason', 'status', 'sizes', 'lines', 'before', 'after',
        'proposed', 'decided_by', 'decided_at', 'decision_note',
    ];

    protected $casts = ['decided_at' => 'datetime'];
}
