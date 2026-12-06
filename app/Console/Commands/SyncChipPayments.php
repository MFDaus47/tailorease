<?php

namespace App\Console\Commands;

use App\Models\Payment;
use App\Support\ChipPayments;
use Illuminate\Console\Command;

/** Every few minutes: asks CHIP about online payments still waiting, in case a callback never arrived. */
class SyncChipPayments extends Command
{
    protected $signature = 'chip:sync';

    protected $description = 'Re-check CHIP payments that are still pending';

    public function handle(): int
    {
        if (! ChipPayments::enabled()) {
            return self::SUCCESS;
        }

        // A minute's grace so the callback, which is usually first, does the work.
        $pending = Payment::query()->where('method', 'chip')->where('status', Payment::PENDING)->where('created_at', '<=', now()->subMinute())->get();

        foreach ($pending as $payment) {
            ChipPayments::sync($payment);
        }

        $this->info($pending->count().' online payment(s) checked.');

        return self::SUCCESS;
    }
}
