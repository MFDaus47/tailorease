import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';

const SHORTCUTS: { title: string; rows: [string, string[]][] }[] = [
    {
        title: 'Selection',
        rows: [
            ['Next or previous layer', ['Tab']],
            ['Top layer on this piece', ['Ctrl', 'A']],
            ['Deselect', ['Esc']],
            ['Delete', ['Del']],
            ['Edit text in place', ['Double-click']],
        ],
    },
    {
        title: 'Arrange',
        rows: [
            ['Duplicate', ['Ctrl', 'D']],
            ['Copy and paste (any piece)', ['Ctrl', 'C', 'V']],
            ['Nudge 1 mm', ['↑', '↓', '←', '→']],
            ['Nudge 10 mm', ['Shift', 'Arrow']],
            ['Flip horizontal', ['Shift', 'H']],
            ['Flip vertical', ['Shift', 'V']],
            ['Resize freely', ['Shift', 'drag handle']],
        ],
    },
    {
        title: 'View',
        rows: [
            ['Zoom in or out', ['+', '−']],
            ['Zoom at pointer', ['Ctrl', 'Wheel']],
            ['Pan', ['Space', 'drag']],
            ['Fit to window', ['Ctrl', '0']],
            ['Show the grid', ['Ctrl', 'G']],
            ['Jump to a piece', ['Alt', '1–5']],
        ],
    },
    {
        title: 'History',
        rows: [
            ['Undo', ['Ctrl', 'Z']],
            ['Redo', ['Ctrl', 'Shift', 'Z']],
            ['Redo', ['Ctrl', 'Y']],
            ['Save design', ['Ctrl', 'S']],
            ['This list', ['?']],
        ],
    },
];

export default function KeyboardShortcutsPanel({
    onClose,
}: {
    onClose: () => void;
}) {
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Keyboard shortcuts</DialogTitle>
                    <DialogDescription>
                        On a Mac, use Cmd where this says Ctrl.
                    </DialogDescription>
                </DialogHeader>

                <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
                    {SHORTCUTS.map(({ title, rows }) => (
                        <section key={title}>
                            <h3 className="mb-1.5 text-sm font-bold text-foreground">
                                {title}
                            </h3>
                            <dl>
                                {rows.map(([label, keys]) => (
                                    <div
                                        key={keys.join()}
                                        className="flex items-center justify-between gap-3 py-1"
                                    >
                                        <dt className="text-xs text-muted-foreground">
                                            {label}
                                        </dt>
                                        <dd className="flex shrink-0 gap-1">
                                            {keys.map((key) => (
                                                <kbd
                                                    key={key}
                                                    className="min-w-5 rounded border border-border bg-muted px-1.5 py-0.5 text-center font-sans text-[11px] font-semibold text-foreground"
                                                >
                                                    {key}
                                                </kbd>
                                            ))}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </section>
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    );
}
