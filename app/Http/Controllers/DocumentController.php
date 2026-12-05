<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\Payment;
use App\Support\Documents;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * Quotations, invoices and receipts as PDF. The same checks as the order page decide who
 * may have them.
 */
class DocumentController extends Controller
{
    public function invoice(Order $order): Response
    {
        Gate::authorize('view', $order);

        $order = Order::with('customer')->findOrFail((string) $order->id);
        $data = Documents::forOrder($order);

        return Pdf::loadView('pdf.order', $data)->setPaper('a4')
            ->download(strtolower($data['title']).'-'.$data['number'].'.pdf');
    }

    public function receipt(Payment $payment): Response
    {
        Gate::authorize('viewReceipt', $payment);
        abort_unless($payment->status === Payment::VERIFIED, 404);

        $data = Documents::forReceipt($payment);

        return Pdf::loadView('pdf.receipt', $data)->setPaper('a4')
            ->download('receipt-'.$data['number'].'.pdf');
    }
}
