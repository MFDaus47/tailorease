<?php

namespace App\Models;

use MongoDB\Laravel\Eloquent\Model;

/**
 * @property string $id
 * @property string $slug
 * @property string $name
 * @property string $category
 * @property array<int, string>|null $tags
 * @property string $svg
 * @property bool $active
 */
class Sticker extends Model
{
    protected $fillable = [
        'name',
        'slug',
        'category',
        'tags',
        'svg',
        'active',
    ];

    protected $attributes = [
        'active' => true,
        'tags' => [],
    ];

    protected $casts = [
        'active' => 'boolean',
    ];
}
