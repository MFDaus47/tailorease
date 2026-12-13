<?php

namespace App\Support;

use App\Models\Payment;
use Illuminate\Support\Carbon;

class PaymentFormatter
{
    /**
     * A payment for the pages. Money is ringgit, times are UTC ISO 8601, and the receipt
     * is only a flag: the file is fetched through its own authorised route.
     *
     * @return array<string, mixed>
     */
    public static function present(Payment $payment): array
    {
        return [
            'id' => (string) $payment->id,
            'kind' => (string) $payment->kind,
            'method' => (string) ($payment->method ?? 'legacy'),
            'status' => (string) $payment->status,
            'amount' => Money::toRm((int) $payment->amount_sen),
            'reference' => $payment->reference ?: null,
            'hasReceipt' => filled($payment->receipt_path),
            'note' => $payment->note ?: null,
            'submittedAt' => $payment->created_at ? Carbon::instance($payment->created_at)->utc()->toIso8601ZuluString() : null,
            'verifiedAt' => $payment->verified_at ? Carbon::instance($payment->verified_at)->utc()->toIso8601ZuluString() : null,
        ];
    }
}
