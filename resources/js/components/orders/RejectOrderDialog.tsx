import { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';

const REASONS = [
    'Unable to source required fabric',
    'Delivery date not feasible',
    'Design too complex for current capacity',
    'Other',
];

export default function RejectOrderDialog({
    open,
    busy = false,
    onClose,
    onConfirm,
}: {
    open: boolean;
    busy?: boolean;
    onClose: () => void;
    onConfirm: (reason: string, notes: string) => void;
}) {
    const [reason, setReason] = useState('');
    const [notes, setNotes] = useState('');

    const close = () => {
        setReason('');
        setNotes('');
        onClose();
    };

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
                    <DialogTitle>Reject order</DialogTitle>
                    <DialogDescription>
                        The customer sees this reason on the order.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-2">
                    {REASONS.map((option) => (
                        <label
                            key={option}
                            className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 ${reason === option ? 'border-destructive bg-destructive/10' : 'border-border'}`}
                        >
                            <input
                                type="radio"
                                name="reject-reason"
                                value={option}
                                checked={reason === option}
                                onChange={() => setReason(option)}
                                className="accent-destructive"
                            />
                            <span className="text-sm text-foreground">
                                {option}
                            </span>
                        </label>
                    ))}
                </div>
                <textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    maxLength={1000}
                    aria-label="Notes for the customer"
                    placeholder={
                        reason === 'Other'
                            ? 'Tell the customer why'
                            : 'Additional notes'
                    }
                    rows={3}
                    className="w-full resize-none rounded-lg border border-input bg-[var(--field)] px-3 py-2.5 text-sm focus:outline-none"
                />
                <div className="flex gap-3">
                    <button
                        type="button"
                        onClick={close}
                        className="flex-1 rounded-lg border border-border py-2.5 text-sm font-medium text-muted-foreground"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        disabled={
                            !reason ||
                            (reason === 'Other' && !notes.trim()) ||
                            busy
                        }
                        onClick={() => onConfirm(reason, notes.trim())}
                        className="min-h-11 flex-1 rounded-md bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-40"
                    >
                        Confirm rejection
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
