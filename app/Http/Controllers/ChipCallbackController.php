<?php

namespace App\Http\Controllers;

use App\Models\Payment;
use App\Support\ChipPayments;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * CHIP's success callback. It is unauthenticated, so it is never believed: it only names a
 * purchase, and ChipPayments asks CHIP itself whether that purchase is paid.
 */
class ChipCallbackController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $id = $request->input('id');
        $payment = is_string($id) ? Payment::query()->where('chip_purchase_id', $id)->where('status', Payment::PENDING)->first() : null;

        if ($payment) {
            ChipPayments::sync($payment);
        }

        return response()->noContent();
    }
}
