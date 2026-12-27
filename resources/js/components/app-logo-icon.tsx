import { cn } from '@/lib/utils';

/** The shop mark: a navy shirt with a gold measuring tape. */
export default function AppLogoIcon({ className }: { className?: string }) {
    return (
        <img
            src="/logo.png"
            alt=""
            width={36}
            height={36}
            draggable={false}
            className={cn(
                'size-8 rounded-[20%] bg-[#f7f3ea] object-contain',
                className,
            )}
        />
    );
}
