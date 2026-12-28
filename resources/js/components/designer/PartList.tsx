import { useEffect, useRef } from 'react';
import type { StudioPart } from '../../lib/studio-parts';

interface PartListProps {
    parts: StudioPart[];
    activeId: string;
    /** Cloth colour per colour part, and layer count per art part, shown beside the name. */
    colours: Record<string, string>;
    counts: Record<string, number>;
    onPick: (part: StudioPart) => void;
    /** Vertical on a laptop, a row you swipe on a phone. */
    orientation: 'column' | 'row';
}

/** Every thing you can change, always visible, with what it is now. */
export default function PartList({
    parts,
    activeId,
    colours,
    counts,
    onPick,
    orientation,
}: PartListProps) {
    const column = orientation === 'column';
    const listRef = useRef<HTMLElement>(null);

    // On a phone only half the parts fit, so the one being worked on is brought into view.
    useEffect(() => {
        listRef.current
            ?.querySelector('[aria-current]')
            ?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }, [activeId]);

    return (
        <nav
            ref={listRef}
            aria-label="Parts of the shirt"
            className={
                column
                    ? 'hidden w-44 shrink-0 flex-col gap-1 overflow-y-auto border-r border-border bg-card p-3 md:flex'
                    : 'flex shrink-0 gap-1.5 overflow-x-auto scroll-smooth border-t border-border bg-card px-3 py-2 motion-reduce:scroll-auto md:hidden'
            }
        >
            {column && (
                <p className="px-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    Parts
                </p>
            )}
            {parts.map((part) => {
                const active = part.id === activeId;
                const colour = part.kind === 'colour' ? colours[part.id] : null;
                const count = part.kind === 'art' ? (counts[part.id] ?? 0) : 0;

                return (
                    <button
                        key={part.id}
                        type="button"
                        aria-current={active ? 'true' : undefined}
                        onClick={() => onPick(part)}
                        className={`flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm font-semibold whitespace-nowrap transition-colors ${
                            active
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-transparent text-foreground hover:bg-foreground/10'
                        }`}
                    >
                        {colour && (
                            <span
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0 rounded-full border border-foreground/30"
                                style={{ background: colour }}
                            />
                        )}
                        <span>{part.label}</span>
                        {count > 0 && (
                            <span
                                className={`ml-auto rounded-full px-1.5 text-[11px] ${active ? 'bg-primary-foreground/20' : 'bg-secondary text-muted-foreground'}`}
                            >
                                {count}
                            </span>
                        )}
                    </button>
                );
            })}
        </nav>
    );
}
