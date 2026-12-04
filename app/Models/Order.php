<?php

namespace App\Models;

use App\Support\OrderNumber;
use App\Support\OrderNumbers;
use Database\Factories\OrderFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use MongoDB\Laravel\Eloquent\Model;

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
    ];

    protected static function booted(): void
    {
        static::creating(function (Order $order): void {
            if (! filled($order->number)) {
                $order->number = OrderNumber::next();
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

    public function customer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'customer_id');
    }
}
