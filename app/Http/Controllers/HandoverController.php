<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\Payment;
use App\Rules\IsUploadKind;
use App\Support\Money;
use App\Support\Notifier;
use App\Support\StoredFile;
use App\Support\UploadKind;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/**
 * Getting a finished order to its customer: the counter looks up a pickup code, the shop
 * records a parcel it has sent, and the customer says it arrived.
 */
class HandoverController extends Controller
{
    private const PHOTO_LIMIT = 3;

    /** Opens the order a pickup code belongs to. It changes nothing. */
    public function lookup(Request $request): RedirectResponse
    {
        $code = (string) $request->validate(['code' => ['required', 'digits:6']])['code'];
        $order = Order::query()->where('pickup_code', $code)->where('status', 'ready')->first();

        if (! $order) {
            throw ValidationException::withMessages(['code' => 'No order is waiting with that code.']);
        }

        return redirect()->route('order-tracking', $order);
    }

    /** Records the courier's tracking number and photos. Sending again corrects them. */
    public function dispatch(Request $request, Order $order): RedirectResponse
    {
        Gate::authorize('advance', $order);
        $order = Order::findOrFail((string) $order->id);

        if ($order->status !== 'ready' || $order->fulfilment !== 'delivery') {
            return $this->refuse('Only a delivery order that is ready can be sent out.');
        }

        $request->merge(['tracking_number' => strtoupper((string) preg_replace('/\s+/', '', (string) $request->input('tracking_number')))]);
        $old = $this->photoPaths($order);

        $data = $request->validate([
            'tracking_number' => ['required', 'string', 'regex:/^[A-Z0-9-]{6,40}$/'],
            'photos' => [Rule::requiredIf($old === []), 'array', 'max:'.self::PHOTO_LIMIT],
            'photos.*' => ['file', 'max:8192', new IsUploadKind(['png', 'jpg', 'webp'])],
            'unpaid_reason' => ['nullable', 'string', 'max:255'],
        ], [
            'tracking_number.regex' => 'Use 6 to 40 letters, numbers or dashes.',
            'photos.required' => 'Add at least one photo of the parcel or the courier receipt.',
        ]);

        $owed = $this->owedSen($order);
        $reason = trim((string) ($data['unpaid_reason'] ?? ''));

        if ($owed > 0 && $reason === '') {
            throw ValidationException::withMessages([
                'unpaid_reason' => Money::format($owed).' is still to pay. Take the payment, or give a reason to send it without it.',
            ]);
        }

        $new = array_map(
            fn (UploadedFile $photo) => ['path' => StoredFile::put('dispatch-photos', UploadKind::extensionFor($photo), (string) $photo->get())],
            array_values((array) $request->file('photos', [])),
        );

        $order->update([
            'tracking_number' => $data['tracking_number'],
            'dispatched_at' => now(),
            'dispatch_unpaid_reason' => $owed > 0 ? $reason : null,
            ...($new === [] ? [] : ['dispatch_photos' => $new]),
        ]);

        if ($new !== []) {
            StoredFile::disk()->delete($old);
        }

        Notifier::to(
            (string) $order->customer_id,
            'order',
            'Order sent out',
            "{$order->number} is on its way. Tracking number {$data['tracking_number']}.",
            (string) $order->id,
            mail: true,
        );

        return $this->done('Marked as sent. The customer has been told.');
    }

    /** The customer says the parcel arrived, which completes the order. */
    public function received(Request $request, Order $order): RedirectResponse
    {
        Gate::authorize('receive', $order);
        $order = Order::findOrFail((string) $order->id);

        if ($order->status !== 'ready' || ! $order->dispatched_at) {
            return $this->refuse('This order has not been sent out.');
        }

        if ($this->owedSen($order) > 0) {
            return $this->refuse('Pay the balance first, then confirm it arrived.');
        }

        $order->transitionTo('completed', $request->user(), 'Customer confirmed the parcel arrived');
        Notifier::toTailors('order', 'Parcel received', "The customer received {$order->number}.", (string) $order->id);

        return $this->done('Thank you. Your order is complete.');
    }

    /** @return list<string> */
    private function photoPaths(Order $order): array
    {
        return array_values(array_filter(array_map(
            fn (mixed $photo) => (string) (((array) $photo)['path'] ?? ''),
            (array) $order->dispatch_photos,
        )));
    }

    private function owedSen(Order $order): int
    {
        $paid = (int) Payment::query()->where('order_id', (string) $order->id)->where('status', Payment::VERIFIED)->sum('amount_sen');

        return max((int) $order->total_sen - $paid, 0);
    }

    private function refuse(string $message): RedirectResponse
    {
        Inertia::flash('toast', ['type' => 'error', 'message' => $message]);

        return back();
    }

    private function done(string $message): RedirectResponse
    {
        Inertia::flash('toast', ['type' => 'success', 'message' => $message]);

        return back();
    }
}
