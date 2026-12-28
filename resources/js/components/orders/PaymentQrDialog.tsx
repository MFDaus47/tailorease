import { router } from '@inertiajs/react';
import { useEffect } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { formatRM } from '@/lib/money';

export type PaymentQr = {
    image: string;
    kind: 'deposit' | 'balance';
    amount: number;
};

const CHECK_EVERY_MS = 5000;

/** The QR on the tailor's screen. While it is open, CHIP is asked whether it has been paid. */
export default function PaymentQrDialog({
    open,
    onClose,
    orderId,
    qr,
    paid,
}: {
    open: boolean;
    onClose: () => void;
    orderId: string;
    qr: PaymentQr | null;
    /** Whether the last online payment on the order went through. */
    paid: boolean;
}) {
    const waiting = open && qr !== null;
    const base = `/orders/${encodeURIComponent(orderId)}/payments/qr`;

    useEffect(() => {
        if (!waiting) {
            return;
        }

        const timer = window.setInterval(() => {
            router.post(
                `${base}/check`,
                {},
                {
                    // In the background, so a check never cuts off a tap on Cancel.
                    async: true,
                    preserveScroll: true,
                    preserveState: true,
                    showProgress: false,
                },
            );
        }, CHECK_EVERY_MS);

        return () => window.clearInterval(timer);
    }, [waiting, base]);

    return (
        <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-sm">
                {qr ? (
                    <>
                        <DialogTitle>
                            {formatRM(qr.amount)} {qr.kind}
                        </DialogTitle>
                        <DialogDescription>
                            Scan with the phone camera. A banking app’s scanner
                            will not read it. This screen updates when it is
                            paid.
                        </DialogDescription>
                        <img
                            src={qr.image}
                            alt="QR code that opens the payment page"
                            className="mx-auto w-full max-w-64 rounded-md border border-border"
                        />
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={() =>
                                router.post(
                                    `${base}/cancel`,
                                    {},
                                    {
                                        preserveScroll: true,
                                        onSuccess: onClose,
                                    },
                                )
                            }
                        >
                            Cancel and take payment another way
                        </button>
                    </>
                ) : (
                    <>
                        <DialogTitle>
                            {paid ? 'Paid' : 'QR no longer active'}
                        </DialogTitle>
                        <DialogDescription>
                            {paid
                                ? 'The payment has come in.'
                                : 'Nothing was paid. Close this and check the payments on the order.'}
                        </DialogDescription>
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={onClose}
                        >
                            Close
                        </button>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
