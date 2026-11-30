<?php

namespace App\Models;

use App\Support\OrderNumber;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use MongoDB\Laravel\Eloquent\Model;

class Order extends Model
{
    protected $fillable = [
        'customer_id',
        'product_id',
        'product_name',
        'order_name',
        'number',
        'sizes',
        'total_quantity',
        'total',
        'deposit',
        'remaining_balance',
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
    ];

    protected static function booted(): void
    {
        static::creating(function (Order $order): void {
            if (! filled($order->number)) {
                $order->number = OrderNumber::next();
            }
        });
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'customer_id');
    }
}
