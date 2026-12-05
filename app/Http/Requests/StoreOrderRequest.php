<?php

namespace App\Http\Requests;

use App\Rules\IsUploadKind;
use App\Support\OrderNumbers;
use Illuminate\Foundation\Http\FormRequest;

class StoreOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * The form posts multipart data, so quantities arrive as strings. Convert the ones that
     * are clearly whole numbers; anything else stays as sent and fails pricing.
     */
    protected function prepareForValidation(): void
    {
        $this->merge(OrderNumbers::coerceInput($this->only(['items'])));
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
            'due_date' => 'required|date|after:today',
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
        ];
    }
}
