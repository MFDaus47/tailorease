import { Menu } from 'lucide-react';
import { HeaderActions } from '@/components/layouts/HeaderActions';

/** The tailor's top bar: the menu button on a phone, and the shared theme, notification and account controls. */
export default function Header({ onMenu }: { onMenu: () => void }) {
    return (
        <header className="z-10 flex h-14 flex-shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-3 md:px-6">
            <button
                type="button"
                onClick={onMenu}
                aria-label="Open menu"
                className="flex size-11 items-center justify-center rounded-md text-foreground hover:bg-muted md:hidden"
            >
                <Menu size={20} aria-hidden />
            </button>

            <div className="ml-auto">
                <HeaderActions />
            </div>
        </header>
    );
}
