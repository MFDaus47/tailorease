<?php

namespace App\Models;

use App\Exceptions\InvalidOrderTransition;
use App\Exceptions\StaleOrderTransition;
use App\Support\Amendments;
use App\Support\OrderNumber;
use App\Support\OrderNumbers;
use App\Support\OrderStatus;
use App\Support\PickupCode;
use Database\Factories\OrderFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use MongoDB\BSON\UTCDateTime;
use MongoDB\Laravel\Eloquent\Model;

/**
 * @property string $id
 * @property string $customer_id
 * @property string|null $number
 * @property User|null $customer
 * @property string|null $order_name
 * @property string $status
 * @property mixed $status_history
 * @property string|null $notes
 * @property string|null $rejection_reason
 * @property Carbon|null $due_date
 * @property string|null $invoice_number
 * @property string|null $fulfilment
 * @property string|null $delivery_address
 * @property int|null $delivery_fee_sen
 * @property string|null $cancellation_reason
 * @property string|null $cancelled_by
 * @property int|null $refund_due_sen
 * @property int|null $forfeited_sen
 * @property Carbon|null $refunded_at
 * @property string|null $refunded_by
 * @property string|null $pickup_code
 * @property string|null $tracking_number
 * @property mixed $dispatch_photos
 * @property Carbon|null $dispatched_at
 * @property string|null $dispatch_unpaid_reason
 * @property string|null $open_amendment_id
 * @property Carbon|null $amended_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property string|null $product_id
 * @property string|null $product_name
 * @property mixed $sizes
 * @property mixed $items
 * @property int $total_quantity
 * @property int $total_sen
 * @property int $deposit_sen
 * @property int $remaining_balance_sen
 * @property bool $has_design
 * @property string|null $design_id
 * @property mixed $design_doc
 * @property mixed $design_edit
 * @property mixed $design_panels
 * @property string|null $design_file_path
 * @property string|null $design_source_path
 * @property string|null $design_print_path
 * @property string|null $design_front_path
 * @property string|null $design_back_path
 * @property string|null $design_model_path
 * @property string|null $design_vector_path
 * @property string|null $design_vector_raster_path
 * @property int|null $design_vector_pages
 * @property string|null $design_layout_svg_path
 */
class Order extends Model
{
    /** @use HasFactory<OrderFactory> */
    use HasFactory;

    protected $fillable = [
        'customer_id',
        'product_id',
        'product_name',
        'order_name',
        'number',
        'sizes',
        'total_quantity',
        'total_sen',
        'deposit_sen',
        'remaining_balance_sen',
        'due_date',
        'notes',
        'fulfilment',
        'delivery_address',
        'delivery_fee_sen',
        'has_design',
        'design_id',
        'design_file_path',
        'design_source_path',
        'design_print_path',
        'design_front_path',
        'design_back_path',
        'design_edit',
        'design_doc',
        'design_model_path',
        'design_vector_path',
        'design_vector_raster_path',
        'design_vector_pages',
        'design_layout_svg_path',
        'design_panels',
        'items',
        'status',
        'status_history',
        'rejection_reason',
        'pickup_code',
        'tracking_number',
        'dispatch_photos',
        'dispatched_at',
        'dispatch_unpaid_reason',
    ];

    protected $attributes = [
        'status' => 'pending',
        'has_design' => false,
    ];

    protected $casts = [
        'due_date' => 'date',
        'has_design' => 'boolean',
        'total_quantity' => 'integer',
        'total_sen' => 'integer',
        'deposit_sen' => 'integer',
        'remaining_balance_sen' => 'integer',
        'delivery_fee_sen' => 'integer',
        'refund_due_sen' => 'integer',
        'forfeited_sen' => 'integer',
        'refunded_at' => 'datetime',
        'dispatched_at' => 'datetime',
        'amended_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (Order $order): void {
            if (! filled($order->number)) {
                $order->number = OrderNumber::next();
            }

            if (empty($order->status_history)) {
                $order->status_history = [self::historyEntry(null, (string) ($order->status ?: 'pending'), (string) $order->customer_id, 'customer')];
            }

            // Seeders and imports can create an order that is already waiting at the counter.
            if ($order->status === 'ready' && $order->fulfilment !== 'delivery' && ! filled($order->pickup_code)) {
                $order->pickup_code = PickupCode::next();
            }
        });

        // Casts do not reach inside sizes and items, so those are normalised here.
        static::saving(function (Order $order): void {
            foreach (OrderNumbers::order(self::numericAttributes($order)) as $key => $value) {
                $order->setAttribute($key, $value);
            }
        });

        // Eloquent treats the stored "4" and a new 4 as the same value and skips the write,
        // so a string saved long ago would stay a string. Write those straight through.
        static::saved(function (Order $order): void {
            if ($order->wasRecentlyCreated) {
                return;
            }

            $stale = [];

            foreach (self::numericAttributes($order) as $key => $value) {
                if (self::encode($order->getRawOriginal($key)) !== self::encode($value)) {
                    $stale[$key] = $value;
                }
            }

            if ($stale !== []) {
                $order->newQuery()->whereKey($order->getKey())->toBase()->update($stale);
            }
        });
    }

    /**
     * @return array<string, mixed>
     */
    private static function numericAttributes(Order $order): array
    {
        $keys = ['sizes', 'total_quantity', 'total_sen', 'deposit_sen', 'remaining_balance_sen', 'items'];

        return array_intersect_key($order->getAttributes(), array_flip($keys));
    }

    private static function encode(mixed $value): string
    {
        return (string) json_encode($value, JSON_PRESERVE_ZERO_FRACTION);
    }

    /**
     * The only way an order's status changes. It checks the move against OrderStatus, then
     * writes the new status and its history entry in one update that only matches while the
     * order is still in the status the caller saw. A second tab, or two requests at once,
     * therefore cannot repeat a step, add a second entry or send a second notification.
     *
     * @param  array<string, mixed>  $extra  Other fields to set in the same write, such as `rejection_reason`
     *
     * @throws InvalidOrderTransition when the order may not make this move
     * @throws StaleOrderTransition when its status changed since it was loaded
     */
    public function transitionTo(string $to, ?User $by = null, ?string $note = null, array $extra = []): static
    {
        $from = (string) $this->status;

        if (! OrderStatus::canTransition($from, $to)) {
            throw new InvalidOrderTransition($from, $to);
        }

        if ($to === 'ready' && $this->fulfilment !== 'delivery') {
            $extra['pickup_code'] = PickupCode::next();
        } elseif (in_array($to, ['completed', 'cancelled'], true)) {
            $extra['pickup_code'] = null;
        }

        $query = static::query()
            ->where('_id', $this->getKey())
            ->where('status', $from);

        // An unanswered change request holds the order back, so nothing is made from old quantities.
        if (in_array($to, Amendments::BLOCKED_MOVES, true)) {
            $query->whereNull('open_amendment_id');
        }

        $changed = $query
            ->toBase()
            ->update([
                '$set' => [...$extra, 'status' => $to, 'updated_at' => new UTCDateTime(now())],
                '$push' => ['status_history' => self::historyEntry($from, $to, $by ? (string) $by->id : null, (string) ($by?->getAttribute('role') ?? 'system'), $note)],
            ]);

        if ($changed !== 1) {
            throw new StaleOrderTransition($from, $to);
        }

        Log::info('order.status_changed', ['order_id' => (string) $this->getKey(), 'number' => $this->number, 'from' => $from, 'to' => $to, 'by' => $by ? (string) $by->id : null]);

        return $this->refresh();
    }

    /**
     * Saves the customer's changes, but only while the order is still in the status the caller saw. Preparing an
     * edit takes a moment, because its files are stored first, and the tailor may accept the order meanwhile.
     *
     * @param  array<string, mixed>  $changes
     *
     * @throws StaleOrderTransition when its status changed since it was loaded
     */
    public function revise(array $changes): static
    {
        $from = (string) $this->status;
        $this->fill($changes);

        $written = static::query()
            ->where('_id', $this->getKey())
            ->where('status', $from)
            ->toBase()
            ->update(['$set' => [
                ...OrderNumbers::order(array_intersect_key($this->getAttributes(), $changes)),
                'updated_at' => new UTCDateTime(now()),
            ]]);

        if ($written !== 1) {
            throw new StaleOrderTransition($from, $from);
        }

        return $this->refresh();
    }

    /**
     * @return array{from: ?string, to: string, at: UTCDateTime, by_user_id: ?string, by_role: string, note: ?string}
     */
    public static function historyEntry(?string $from, string $to, ?string $userId, string $role, ?string $note = null): array
    {
        return [
            'from' => $from,
            'to' => $to,
            'at' => new UTCDateTime(now()),
            'by_user_id' => $userId,
            'by_role' => $role,
            'note' => $note,
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'customer_id');
    }
}
