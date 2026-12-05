<?php

namespace App\Models;

use Carbon\CarbonInterface;
use Database\Factories\ProductFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use MongoDB\Laravel\Eloquent\Model;

/**
 * @property string $id
 * @property string $name
 * @property string|null $description
 * @property string $category
 * @property string|null $image_path
 * @property string|null $model_path
 * @property int $base_price_sen
 * @property float $deposit_rate
 * @property bool $available
 * @property float $rating
 * @property CarbonInterface|null $archived_at
 */
class Product extends Model
{
    /** @use HasFactory<ProductFactory> */
    use HasFactory;

    protected $fillable = [
        'name',
        'description',
        'category',
        'image_path',
        'model_path',
        'base_price_sen',
        'deposit_rate',
        'available',
        'rating',
    ];

    protected $attributes = [
        'available' => true,
        'rating' => 0.0,
        'deposit_rate' => 0.5,
    ];

    protected $casts = [
        'available' => 'boolean',
        'base_price_sen' => 'integer',
        'deposit_rate' => 'float',
        'rating' => 'float',
        'archived_at' => 'datetime',
    ];

    public function isArchived(): bool
    {
        return $this->archived_at !== null;
    }

    /**
     * Seeded products stored availability as 1/0. MongoDB does not treat that as a boolean.
     *
     * @param  Builder<Product>  $query
     * @return Builder<Product>
     */
    public function scopeAvailable($query)
    {
        return $query->whereIn('available', [true, 1])->whereNull('archived_at');
    }
}
