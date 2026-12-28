<?php

namespace App\Http\Requests;

use App\Models\Order;
use App\Rules\IsUploadKind;
use App\Support\OrderNumbers;
use App\Support\Shop;
use App\Support\TeamList;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class StoreOrderRequest extends FormRequest
{
    /**
     * Checked before anything is validated, so a tailor gets a 403 and not a list of errors.
     * Placing an order is for customers. Changing one is for the customer who placed it.
     */
    public function authorize(): bool
    {
        $order = $this->route('order');

        if ($order instanceof Order) {
            Gate::authorize('update', $order);
        } else {
            Gate::authorize('create', Order::class);
        }

        return true;
    }

    /**
     * The form posts multipart data, so quantities arrive as strings. Convert the ones that
     * are clearly whole numbers; anything else stays as sent and fails pricing.
     */
    /**
     * The tailor has to be able to reach the customer, so an order needs a phone on the profile.
     *
     * @return array<int, callable>
     */
    public function after(): array
    {
        return [function ($validator): void {
            if (! filled($this->user()?->phone)) {
                $validator->errors()->add('phone', 'Add your phone number to your profile so the shop can reach you about this order.');
            }
        }];
    }

    protected function prepareForValidation(): void
    {
        $input = OrderNumbers::coerceInput($this->only(['items']));

        // A team list arrives as one JSON field per line. As separate form fields, a big team would pass PHP's
        // max_input_vars, which drops the rest without an error. Text that is not JSON stays and fails 'array'.
        if (is_array($input['items'] ?? null)) {
            foreach ($input['items'] as $index => $item) {
                if (is_array($item) && is_string($item['players'] ?? null) && strlen($item['players']) <= 60000) {
                    $input['items'][$index]['players'] = json_decode($item['players'], true) ?? $item['players'];
                }
            }
        }

        $this->merge($input);
    }

    /**
     * Customers choose products, sizes and quantities. Prices, totals and the deposit are
     * worked out by OrderPricing from the catalog, so none of them are accepted here.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'order_name' => 'nullable|string|max:80',
            'fulfilment' => ['nullable', 'in:pickup,delivery'],
            'delivery_address' => ['nullable', 'required_if:fulfilment,delivery', 'string', 'max:500'],
            'due_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:'.Shop::today()->addDays((int) config('tailorease.min_lead_days'))->toDateString(), 'before_or_equal:'.Shop::today()->addDays((int) config('tailorease.max_lead_days'))->toDateString()],
            'notes' => 'nullable|string|max:2000',
            'design_id' => 'nullable|string',
            // Files are judged by their bytes, never by name or the type the browser claims.
            // Pictures and pieces up to 15 MB, the print layout and panels up to 5 MB, the shop file up to 50 MB.
            'design_file' => ['nullable', 'file', 'max:15360', new IsUploadKind(['png', 'jpg', 'webp'])],
            'design_source' => ['nullable', 'file', 'max:15360', new IsUploadKind(['png', 'jpg', 'webp'])],
            'design_print' => ['nullable', 'file', 'max:5120', new IsUploadKind(['svg'])],
            'design_front' => ['nullable', 'file', 'max:15360', new IsUploadKind(['png', 'jpg', 'webp'])],
            'design_back' => ['nullable', 'file', 'max:15360', new IsUploadKind(['png', 'jpg', 'webp'])],
            'design_vector' => ['nullable', 'file', 'max:51200', new IsUploadKind(['pdf', 'eps', 'svg'])],
            'design_edit' => 'nullable|string|max:200000',
            'design_doc' => 'nullable|string|max:200000',
            'design_panel_labels' => 'nullable|string|max:20000',
            'design_panels' => 'nullable|array',
            'design_panels.*' => ['file', 'max:5120', new IsUploadKind(['svg', 'png'])],
            'design_model_path' => ['nullable', 'string', 'regex:/^\/models\/[A-Za-z0-9_.-]+\.glb$/'],
            'sheet_removed' => 'nullable|boolean',
            'clear_sheet' => 'nullable|boolean',
            'vector_removed' => 'nullable|boolean',

            // What is being ordered. Sizes and quantities are checked by OrderPricing.
            'items' => 'required|array|min:1|max:20',
            'items.*.product_id' => 'required|string',
            'items.*.sizes' => 'required|array|min:1',
            // The rows are checked by TeamList, and the line's quantities are then counted from them.
            'items.*.players' => 'nullable|array|max:'.TeamList::MAX_PLAYERS,
        ];
    }
}
