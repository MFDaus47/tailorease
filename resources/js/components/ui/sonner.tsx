import { useFlashToast } from '@/hooks/use-flash-toast';
import { useAppearance } from '@/hooks/use-appearance';
import { useRequestProblems } from '@/hooks/use-request-problems';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

function Toaster({ ...props }: ToasterProps) {
    const { appearance } = useAppearance();

    useFlashToast();
    useRequestProblems();

    return (
        <Sonner
            theme={appearance}
            className="toaster group"
            position="bottom-right"
            // Above the tab bar and the order form's total on a phone.
            mobileOffset={{
                bottom: 'calc(84px + env(safe-area-inset-bottom))',
            }}
            style={
                {
                    '--normal-bg': 'var(--popover)',
                    '--normal-text': 'var(--popover-foreground)',
                    '--normal-border': 'var(--border)',
                } as React.CSSProperties
            }
            {...props}
        />
    );
}

export { Toaster };
