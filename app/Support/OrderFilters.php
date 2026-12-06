<?php

namespace App\Support;

use App\Models\Order;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use MongoDB\BSON\Regex;

/**
 * What a list of orders can be narrowed by. It is read from the query string, so a filtered
 * list can be bookmarked and the export can answer the same question the page did.
 */
class OrderFilters
{
    public const PER_PAGE = 25;

    /** Not a status: every order that is not completed, rejected or cancelled. */
    public const ACTIVE = 'active';

    public function __construct(
        public readonly string $search = '',
        public readonly string $status = '',
        public readonly string $from = '',
        public readonly string $to = '',
        public readonly string $dueBefore = '',
    ) {}

    public static function fromRequest(Request $request): self
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'string', Rule::in([...OrderStatus::ALL, self::ACTIVE])],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'due_before' => ['nullable', 'date_format:Y-m-d'],
        ]);

        return new self(
            trim((string) ($data['search'] ?? '')),
            (string) ($data['status'] ?? ''),
            (string) ($data['from'] ?? ''),
            (string) ($data['to'] ?? ''),
            (string) ($data['due_before'] ?? ''),
        );
    }

    /**
     * @param  Builder<Order>  $query
     * @return Builder<Order>
     */
    public function apply(Builder $query): Builder
    {
        if ($this->status === self::ACTIVE) {
            $query->whereNotIn('status', OrderStatus::FINISHED);
        } elseif ($this->status !== '') {
            $query->where('status', $this->status);
        }

        // Days are Malaysian days; the stored times are UTC.
        if ($this->from !== '') {
            $query->where('created_at', '>=', Carbon::createFromFormat('Y-m-d', $this->from, Shop::timezone())->startOfDay()->utc());
        }

        if ($this->to !== '') {
            $query->where('created_at', '<=', Carbon::createFromFormat('Y-m-d', $this->to, Shop::timezone())->endOfDay()->utc());
        }

        if ($this->dueBefore !== '') {
            $query->where('due_date', '<=', Carbon::createFromFormat('Y-m-d', $this->dueBefore, 'UTC')->startOfDay());
        }

        if ($this->search !== '') {
            $this->applySearch($query);
        }

        return $query;
    }

    /**
     * Case-insensitive, and the text is matched literally: "." and "*" are just characters.
     *
     * @param  Builder<Order>  $query
     */
    private function applySearch(Builder $query): void
    {
        $pattern = new Regex(preg_quote($this->search, '/'), 'i');
        $customers = User::query()
            ->where(fn ($users) => $users->where('name', 'regex', $pattern)->orWhere('email', 'regex', $pattern))
            ->limit(100)
            ->get(['_id'])
            ->map(fn (User $user) => (string) $user->id)
            ->all();

        $query->where(function ($match) use ($pattern, $customers) {
            $match->where('number', 'regex', $pattern)
                ->orWhere('order_name', 'regex', $pattern)
                ->orWhere('product_name', 'regex', $pattern);

            if ($customers !== []) {
                $match->orWhereIn('customer_id', $customers);
            }
        });
    }

    /**
     * The filters as the page shows them back.
     *
     * @return array{search: string, status: string, from: string, to: string, due_before: string}
     */
    public function toArray(): array
    {
        return [
            'search' => $this->search,
            'status' => $this->status,
            'from' => $this->from,
            'to' => $this->to,
            'due_before' => $this->dueBefore,
        ];
    }

    /**
     * @param  LengthAwarePaginator<int, mixed>  $paginator
     * @return array{page: int, lastPage: int, total: int, perPage: int, from: int, to: int}
     */
    public static function pageInfo(LengthAwarePaginator $paginator): array
    {
        return [
            'page' => $paginator->currentPage(),
            'lastPage' => $paginator->lastPage(),
            'total' => $paginator->total(),
            'perPage' => $paginator->perPage(),
            'from' => (int) $paginator->firstItem(),
            'to' => (int) $paginator->lastItem(),
        ];
    }
}
