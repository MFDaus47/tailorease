<?php

namespace App\Models;

use Database\Factories\DesignFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use MongoDB\Laravel\Eloquent\Model;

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
