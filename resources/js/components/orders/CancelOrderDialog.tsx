import { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';

export type Settlement = 'refund' | 'forfeit';

export default function CancelOrderDialog({
    open,
    byTailor,
    needsSettlement,
    busy = false,
    error = null,
    onClose,
    onConfirm,
}: {
    open: boolean;
    byTailor: boolean;
    // Money has already been verified, so the tailor must say what happens to it.
    needsSettlement: boolean;
    busy?: boolean;
    error?: string | null;
    onClose: () => void;
    onConfirm: (reason: string, settlement: Settlement | null) => void;
}) {
    const [reason, setReason] = useState('');
    const [settlement, setSettlement] = useState<Settlement | null>(null);

    const close = () => {
        setReason('');
        setSettlement(null);
        onClose();
    };

    const ready =
        reason.trim() !== '' && (!needsSettlement || settlement !== null);

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (!next) {
                    close();
                }
            }}
        >
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Cancel order</DialogTitle>
                    <DialogDescription>
                        {byTailor
                            ? 'The customer is told why. This cannot be undone.'
                            : 'The shop is told. This cannot be undone.'}
                    </DialogDescription>
                </DialogHeader>
                <textarea
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Why is this order being cancelled?"
                    maxLength={255}
                    rows={3}
                    className="w-full resize-none rounded-lg border border-input bg-[var(--field)] px-3 py-2.5 text-sm focus:outline-none"
                />
                {needsSettlement && (
                    <div className="space-y-2">
                        <p className="text-sm font-medium text-foreground">
                            Payments were already verified. What happens to
                            them?
                        </p>
                        {(
                            [
                                ['refund', 'Refund the customer'],
                                ['forfeit', 'Keep the payment'],
                            ] as const
                        ).map(([value, label]) => (
                            <label
                                key={value}
                                className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 ${settlement === value ? 'border-destructive bg-destructive/10' : 'border-border'}`}
                            >
                                <input
                                    type="radio"
                                    name="cancel-settlement"
                                    checked={settlement === value}
                                    onChange={() => setSettlement(value)}
                                    className="accent-[var(--destructive)]"
                                />
                                <span className="text-sm text-foreground">
                                    {label}
                                </span>
                            </label>
                        ))}
                    </div>
                )}
                {error && <p className="text-sm text-destructive">{error}</p>}
                <div className="flex gap-3">
                    <button
                        type="button"
                        onClick={close}
                        className="flex-1 rounded-lg border border-border py-2.5 text-sm font-medium text-muted-foreground"
                    >
                        Keep order
                    </button>
                    <button
                        type="button"
                        disabled={!ready || busy}
                        onClick={() => onConfirm(reason.trim(), settlement)}
                        className="min-h-11 flex-1 rounded-md bg-destructive text-sm font-semibold text-destructive-foreground hover:opacity-90 disabled:opacity-40"
                    >
                        Yes, cancel order
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
