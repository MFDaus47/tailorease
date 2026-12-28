import { Link } from '@inertiajs/react';
import { Menu } from 'lucide-react';
import AppLogoIcon from '@/components/app-logo-icon';
import { HeaderActions } from '@/components/layouts/HeaderActions';
import { homePath } from '@/lib/home-path';

/** The tailor's top bar: the menu button and the logo on a phone (the sidebar has them on a desktop), and the shared theme, notification and account controls. */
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
            <Link
                href={homePath('tailor')}
                className="flex min-h-11 items-center gap-2 pr-2 md:hidden"
            >
                <AppLogoIcon className="size-7 flex-none" />
                <span className="font-display text-lg leading-none font-bold tracking-tight">
                    Tailor-Ease
                </span>
            </Link>

            <div className="ml-auto">
                <HeaderActions />
            </div>
        </header>
    );
}
