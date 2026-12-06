import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

/** Colours offered for garments and artwork. Plain hex values, because they end up on fabric. */
export const PALETTE = [
    '#ffffff',
    '#111111',
    '#7f8c8d',
    '#1a1a2e',
    '#2c3e50',
    '#2980b9',
    '#16a085',
    '#27ae60',
    '#f39c12',
    '#e67e22',
    '#c0392b',
    '#8e44ad',
];

/** Closes a popover on an outside press or Escape. */
export function useDismiss(
    open: boolean,
    close: () => void,
    ref: React.RefObject<HTMLElement | null>,
) {
    useEffect(() => {
        if (!open) {
            return;
        }

        const away = (event: MouseEvent | TouchEvent) => {
            if (!ref.current?.contains(event.target as Node)) {
                close();
            }
        };
        const escape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                close();
            }
        };
        document.addEventListener('mousedown', away);
        document.addEventListener('touchstart', away);
        document.addEventListener('keydown', escape);

        return () => {
            document.removeEventListener('mousedown', away);
            document.removeEventListener('touchstart', away);
            document.removeEventListener('keydown', escape);
        };
    }, [open, close, ref]);
}

export const chip =
    'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border border-transparent px-2 text-xs font-semibold text-foreground transition-colors hover:bg-foreground/10 disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent';

export function Divider() {
    return (
        <span
            aria-hidden="true"
            className="mx-1 h-5 w-px shrink-0 bg-foreground/20"
        />
    );
}

/** A toolbar button that can be switched on. */
export function ToolButton({
    label,
    on = false,
    disabled = false,
    onClick,
    children,
}: {
    label: string;
    on?: boolean;
    disabled?: boolean;
    onClick: () => void;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={on}
            disabled={disabled}
            onClick={onClick}
            className={`${chip} w-8 px-0 ${on ? 'bg-primary text-primary-foreground hover:bg-primary' : ''}`}
        >
            {children}
        </button>
    );
}

/**
 * A button that opens a small panel under it. The panel is fixed to the screen, not to the button, so a
 * toolbar that scrolls sideways on a phone cannot clip it.
 */
export function Pop({
    label,
    trigger,
    width = 224,
    children,
}: {
    label: string;
    trigger: ReactNode;
    width?: number;
    children: (close: () => void) => ReactNode;
}) {
    const [at, setAt] = useState<{ left: number; top: number } | null>(null);
    const ref = useRef<HTMLDivElement>(null);
    const close = () => setAt(null);
    useDismiss(at !== null, close, ref);

    const toggle = () => {
        if (at) {
            close();

            return;
        }

        const box = ref.current?.getBoundingClientRect();

        if (box) {
            setAt({
                left: Math.max(
                    8,
                    Math.min(box.left, window.innerWidth - width - 8),
                ),
                top: box.bottom + 6,
            });
        }
    };

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                title={label}
                aria-label={label}
                aria-expanded={at !== null}
                aria-haspopup="dialog"
                onClick={toggle}
                className={`${chip} ${at ? 'bg-foreground/10' : ''}`}
            >
                {trigger}
            </button>

            {at && (
                <div
                    role="dialog"
                    aria-label={label}
                    style={{ width, left: at.left, top: at.top }}
                    className="fixed z-[70] max-w-[calc(100vw-1rem)] rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-xl"
                >
                    {children(close)}
                </div>
            )}
        </div>
    );
}

/** A round colour chip. The ring shows which one is in use. */
export function Swatch({
    color,
    active,
    label,
    onClick,
}: {
    color: string;
    active: boolean;
    label?: string;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            title={label ?? color}
            aria-label={label ?? color}
            aria-pressed={active}
            onClick={onClick}
            style={{ background: color }}
            className={`h-6 w-6 rounded-full border border-foreground/25 transition-transform hover:scale-110 ${active ? 'ring-2 ring-primary ring-offset-2 ring-offset-popover' : ''}`}
        />
    );
}

/** The swatches plus a free colour picker. */
export function ColourPicker({
    value,
    onChange,
    allowNone = false,
}: {
    value: string;
    onChange: (hex: string) => void;
    allowNone?: boolean;
}) {
    const hex = /^#[0-9a-f]{6}$/i.test(value) ? value : '#000000';

    return (
        <div className="flex flex-col gap-2">
            <div className="grid grid-cols-6 gap-2">
                {PALETTE.map((colour) => (
                    <Swatch
                        key={colour}
                        color={colour}
                        active={value.toLowerCase() === colour}
                        onClick={() => onChange(colour)}
                    />
                ))}
            </div>
            <label className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
                Any colour
                <input
                    type="color"
                    value={hex}
                    onChange={(event) => onChange(event.target.value)}
                    className="h-7 w-12 cursor-pointer rounded border border-border bg-transparent p-0.5"
                />
            </label>
            {allowNone && (
                <button
                    type="button"
                    onClick={() => onChange('')}
                    className="rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground hover:bg-foreground/10"
                >
                    No colour
                </button>
            )}
        </div>
    );
}
