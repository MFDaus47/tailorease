import { BULK_SIZES, normalizeSizes } from '@/lib/sizes';
import { cn } from '@/lib/utils';

/**
 * The size breakdown as a grading table: size on top, how many below, dashed ruled columns.
 * Sizes with none ordered are left out. `sizes` may hold strings (form data), so it goes through normalizeSizes.
 */
export function SizeChart({
    sizes,
    className,
}: {
    sizes: unknown;
    className?: string;
}) {
    const extra =
        sizes && typeof sizes === 'object'
            ? Object.keys(sizes).filter((code) => !BULK_SIZES.includes(code))
            : [];
    const counts = normalizeSizes(sizes, [...BULK_SIZES, ...extra]);
    const shown = Object.entries(counts).filter(([, count]) => count > 0);

    if (shown.length === 0) {
        return null;
    }

    return (
        <dl
            aria-label="Sizes ordered"
            className={cn(
                'divide-line border-line grid divide-x-[1.5px] divide-dashed border-y-[1.5px]',
                className,
            )}
            style={{
                gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))`,
            }}
        >
            {shown.map(([code, count]) => (
                <div key={code} className="px-1 pt-2.5 pb-2 text-center">
                    <dt className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground">
                        {code}
                    </dt>
                    <dd className="font-display text-[22px] leading-none font-bold">
                        {count}
                    </dd>
                </div>
            ))}
        </dl>
    );
}
