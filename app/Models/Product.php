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
 * @property string|null $fabric
 * @property string|null $colours
 * @property string|null $lead_time
 * @property string|null $minimum_order
 * @property CarbonInterface|null $archived_at
 * @property mixed $sizes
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
        'fabric',
        'colours',
        'lead_time',
        'minimum_order',
        'sizes',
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

    /** The sizes every product offers until the tailor sets its own. Chest is a plain note shown to the customer. */
    public const DEFAULT_SIZES = [
        ['code' => 'XS', 'surcharge_sen' => 0, 'chest' => 'Extra Small — fits 28–30" chest'],
        ['code' => 'S', 'surcharge_sen' => 0, 'chest' => 'Small — fits 34–36" chest'],
        ['code' => 'M', 'surcharge_sen' => 0, 'chest' => 'Medium — fits 38–40" chest'],
        ['code' => 'L', 'surcharge_sen' => 0, 'chest' => 'Large — fits 42–44" chest'],
        ['code' => 'XL', 'surcharge_sen' => 0, 'chest' => 'Extra Large — fits 46–48" chest'],
        ['code' => 'XXL', 'surcharge_sen' => 0, 'chest' => 'Double XL — fits 50–52" chest'],
    ];

    /**
     * The sizes this product is sold in, in order: a code, what each piece of that size costs on
     * top of the base price (whole sen), and a chest or fit note.
     *
     * @return list<array{code: string, surcharge_sen: int, chest: string|null}>
     */
    public function sizeList(): array
    {
        $stored = $this->sizes instanceof \Traversable ? iterator_to_array($this->sizes) : $this->sizes;
        $list = [];

        foreach (is_array($stored) ? $stored : [] as $entry) {
            $entry = $entry instanceof \Traversable ? iterator_to_array($entry) : (array) $entry;

            if (isset($entry['code'])) {
                $list[] = [
                    'code' => (string) $entry['code'],
                    'surcharge_sen' => max(0, (int) ($entry['surcharge_sen'] ?? 0)),
                    'chest' => filled($entry['chest'] ?? null) ? (string) $entry['chest'] : null,
                ];
            }
        }

        return $list === [] ? self::DEFAULT_SIZES : $list;
    }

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
