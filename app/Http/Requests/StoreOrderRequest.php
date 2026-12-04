<?php

namespace App\Http\Requests;

use App\Support\OrderNumbers;
use Illuminate\Foundation\Http\FormRequest;

class StoreOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * The form posts multipart data, so numbers arrive as strings. Convert the ones that
     * are clearly numbers; anything else stays as sent and fails validation.
     */
    protected function prepareForValidation(): void
    {
        $this->merge(OrderNumbers::coerceInput($this->only([
            'sizes', 'total_quantity', 'total', 'deposit', 'remaining_balance', 'items',
        ])));
    }

    public function rules(): array
    {
        return [
            // Top-level summary fields (derived from items for backward compat)
            'product_id' => 'nullable|string',
            'product_name' => 'required|string|max:255',
            'order_name' => 'nullable|string|max:80',
            'sizes' => 'required|array|min:1',
            'total_quantity' => 'required|integer|min:1',
            'total' => 'required|numeric|min:0',
            'deposit' => 'required|numeric|min:0',
            'remaining_balance' => 'nullable|numeric|min:0',
            'due_date' => 'required|date|after:today',
            'notes' => 'nullable|string',
            'has_design' => 'boolean',
            'design_id' => 'nullable|string',
            'design_file' => 'nullable|file|max:307200',
            'design_source' => 'nullable|file|max:307200',
            'design_print' => 'nullable|file|max:307200',
            'design_front' => 'nullable|file|max:307200',
            'design_back' => 'nullable|file|max:307200',
            'design_vector' => 'nullable|file|max:307200',
            'design_file_path' => 'nullable|string',
            'design_edit' => 'nullable|string|max:200000',
            'design_doc' => 'nullable|string|max:200000',
            'design_panel_labels' => 'nullable|string|max:20000',
            'design_panels' => 'nullable|array',
            'design_panels.*' => 'file|max:307200',
            'design_model_path' => ['nullable', 'string', 'regex:/^\/models\/[A-Za-z0-9_.-]+\.glb$/'],
            'sheet_removed' => 'nullable|boolean',
            'clear_sheet' => 'nullable|boolean',
            'vector_removed' => 'nullable|boolean',

            // Multi-product items array
            'items' => 'nullable|array',
            'items.*.product_id' => 'nullable|string',
            'items.*.product_name' => 'required_with:items|string|max:255',
            'items.*.sizes' => 'required_with:items|array|min:1',
            'items.*.total_quantity' => 'required_with:items|integer|min:1',
            'items.*.base_price' => 'required_with:items|numeric|min:0',
            'items.*.subtotal' => 'required_with:items|numeric|min:0',
        ];
    }
}
