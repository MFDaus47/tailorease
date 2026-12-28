import {
    ChevronLeft,
    CircleCheck,
    Download,
    Ellipsis,
    Keyboard,
    Redo2,
    Sparkles,
    TriangleAlert,
    Undo2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useDismiss } from './ui';

export type PrintCheck = { fail: number; warn: number } | null;

interface TopbarProps {
    designName: string;
    canUndo: boolean;
    canRedo: boolean;
    /** Result of the latest print check, or null while it is running or there is nothing to check. */
    check: PrintCheck;
    onBack: () => void;
    onUndo: () => void;
    onRedo: () => void;
    onOpenShortcuts: () => void;
    onOpenShowcase: () => void;
    onOpenPreflight: () => void;
    onExport: (format: 'jpeg' | 'png' | 'svg') => void;
    onSave: () => void;
    isSaving: boolean;
}

/** Back, name, undo and redo, the print check, one More menu, and Save. */
export default function Topbar({
    designName,
    canUndo,
    canRedo,
    check,
    onBack,
    onUndo,
    onRedo,
    onOpenShortcuts,
    onOpenShowcase,
    onOpenPreflight,
    onExport,
    onSave,
    isSaving,
}: TopbarProps) {
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);
    const moreRef = useRef<HTMLButtonElement>(null);
    useDismiss(menuOpen, () => setMenuOpen(false), menuRef);

    const pick = (action: () => void) => () => {
        // The menu goes away, so a window opened from it hands the keyboard back to this button.
        moreRef.current?.focus();
        action();
        setMenuOpen(false);
    };

    const bad = check !== null && check.fail > 0;
    const warn = check !== null && !bad && check.warn > 0;
    const checkLabel =
        check === null
            ? 'Print check'
            : bad
              ? `${check.fail} to fix`
              : warn
                ? `${check.warn} to review`
                : 'No issues';

    return (
        <header className="designer-topbar" role="banner">
            <div className="topbar-group topbar-group--left min-w-0">
                <button
                    className="topbar-back-btn"
                    onClick={onBack}
                    aria-label="Back to order form"
                >
                    <ChevronLeft size={14} aria-hidden="true" />
                    <span className="hidden sm:inline">Back</span>
                </button>
                <span
                    className="hidden min-w-0 truncate font-display text-sm font-bold text-foreground sm:block"
                    title={designName}
                >
                    {designName}
                </span>
            </div>

            <div className="topbar-group topbar-group--center">
                <button
                    className={`topbar-icon-btn ${!canUndo ? 'topbar-icon-btn--disabled' : ''}`}
                    onClick={onUndo}
                    disabled={!canUndo}
                    title="Undo (Ctrl+Z)"
                    aria-label="Undo"
                >
                    <Undo2 size={15} aria-hidden="true" />
                </button>
                <button
                    className={`topbar-icon-btn ${!canRedo ? 'topbar-icon-btn--disabled' : ''}`}
                    onClick={onRedo}
                    disabled={!canRedo}
                    title="Redo (Ctrl+Y)"
                    aria-label="Redo"
                >
                    <Redo2 size={15} aria-hidden="true" />
                </button>
            </div>

            <div className="topbar-group topbar-group--right">
                <button
                    type="button"
                    onClick={onOpenPreflight}
                    title="Print check: every piece against its cut line"
                    className={`flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs font-semibold transition-colors ${
                        bad
                            ? 'border-late/50 bg-late-bg text-late'
                            : warn
                              ? 'border-you/50 bg-you-bg text-you'
                              : check
                                ? 'border-done/50 bg-done-bg text-done'
                                : 'border-border text-muted-foreground hover:text-foreground'
                    }`}
                >
                    {bad || warn ? (
                        <TriangleAlert size={14} aria-hidden="true" />
                    ) : (
                        <CircleCheck size={14} aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">{checkLabel}</span>
                    <span className="sr-only sm:hidden">{checkLabel}</span>
                </button>

                <div className="export-dropdown-wrapper" ref={menuRef}>
                    <button
                        ref={moreRef}
                        className="topbar-icon-btn"
                        onClick={() => setMenuOpen((open) => !open)}
                        aria-label="More"
                        aria-expanded={menuOpen}
                        aria-haspopup="menu"
                        title="More"
                    >
                        <Ellipsis size={16} aria-hidden="true" />
                    </button>

                    {menuOpen && (
                        <div
                            className="export-dropdown"
                            role="menu"
                            style={{ minWidth: 224 }}
                        >
                            <button
                                role="menuitem"
                                className="export-dropdown-item"
                                onClick={pick(onOpenShowcase)}
                            >
                                <Sparkles size={14} aria-hidden="true" />
                                Showcase
                            </button>
                            <button
                                role="menuitem"
                                className="export-dropdown-item"
                                onClick={pick(() => onExport('png'))}
                            >
                                <Download size={14} aria-hidden="true" />
                                Flat sheet <span>.png</span>
                            </button>
                            <button
                                role="menuitem"
                                className="export-dropdown-item"
                                onClick={pick(() => onExport('jpeg'))}
                            >
                                <Download size={14} aria-hidden="true" />
                                Flat sheet <span>.jpg</span>
                            </button>
                            <button
                                role="menuitem"
                                className="export-dropdown-item"
                                onClick={pick(() => onExport('svg'))}
                            >
                                <Download size={14} aria-hidden="true" />
                                Print layout <span>.svg</span>
                            </button>
                            <button
                                role="menuitem"
                                className="export-dropdown-item pointer-coarse:hidden!"
                                onClick={pick(onOpenShortcuts)}
                            >
                                <Keyboard size={14} aria-hidden="true" />
                                Keyboard shortcuts
                            </button>
                        </div>
                    )}
                </div>

                <button
                    className={`topbar-btn topbar-btn--primary ${isSaving ? 'topbar-btn--loading' : ''}`}
                    onClick={onSave}
                    disabled={isSaving}
                >
                    {isSaving ? (
                        <>
                            <span className="spinner" aria-hidden="true" />
                            Saving…
                        </>
                    ) : (
                        <>
                            <span className="sm:hidden">Save</span>
                            <span className="hidden sm:inline">
                                Save &amp; continue
                            </span>
                        </>
                    )}
                </button>
            </div>
        </header>
    );
}
