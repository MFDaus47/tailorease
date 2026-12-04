import PaymentsCard from '@/components/orders/PaymentsCard';
import type { Payment } from '@/components/orders/PaymentsCard';

export default function PaymentsToVerify({
    payments = [],
}: {
    payments?: Payment[];
}) {
    return (
        <div className="mx-auto max-w-3xl space-y-5">
            <div>
                <h1 className="text-xl font-bold text-foreground">
                    Payments to verify
                </h1>
                <p className="mt-0.5 text-sm text-muted-foreground">
                    Check the money arrived in the shop account, then verify.
                    Oldest first.
                </p>
            </div>
            {payments.length === 0 ? (
                <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                    Nothing is waiting.
                </div>
            ) : (
                <PaymentsCard
                    payments={payments}
                    canVerify
                    title={`${payments.length} waiting`}
                />
            )}
        </div>
    );
}
