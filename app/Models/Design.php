<?php

namespace App\Models;

use Database\Factories\DesignFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use MongoDB\Laravel\Eloquent\Model;

/**
 * @property string $id
 * @property string $user_id
 * @property string|null $order_id
 * @property string $name
 * @property string $product_type
 * @property string $shirt_color
 * @property array<int, mixed>|null $elements
 * @property array<string, mixed>|null $production
 * @property string|null $preview_path
 * @property string|null $preview_layout
 * @property string|null $print_path
 */
class Design extends Model
{
    /** @use HasFactory<DesignFactory> */
    use HasFactory;

    protected $fillable = [
        'user_id',
        'order_id',
        'name',
        'product_type',
        'shirt_color',
        'elements',
        'production',
        'preview_path',
        'preview_layout',
        'print_path',
    ];
}
