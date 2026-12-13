<?php

namespace App\Rules;

use App\Support\UploadKind;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Http\UploadedFile;

/**
 * Accepts an upload only when its bytes say it is one of the listed kinds.
 */
class IsUploadKind implements ValidationRule
{
    private const LABELS = ['png' => 'PNG', 'jpg' => 'JPG', 'webp' => 'WebP', 'pdf' => 'PDF or AI', 'eps' => 'EPS or AI', 'svg' => 'SVG'];

    /**
     * @param  list<string>  $kinds
     */
    public function __construct(private readonly array $kinds) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $kind = $value instanceof UploadedFile ? UploadKind::detect((string) $value->getRealPath()) : null;

        if ($kind === null || ! in_array($kind, $this->kinds, true)) {
            $fail('The :attribute must be a '.implode(', ', array_map(fn ($kind) => self::LABELS[$kind] ?? $kind, $this->kinds)).' file.');
        }
    }
}
