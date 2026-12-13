import { Link } from '@inertiajs/react';
import { productPicture } from '@/lib/garments';
import { formatRM } from '@/lib/money';
import { cn } from '@/lib/utils';

export type TileProduct = {
    id: string;
    name: string;
    category?: string;
    image: string;
    modelPath?: string | null;
    basePrice: number;
};

/**
 * A garment standing on the shelf under the lamp: its render, a dashed line for the floor, the name and the
 * price per piece. The whole tile opens the order form for it.
 */
export function ProductTile({
    product,
    href,
    className,
}: {
    product: TileProduct;
    href?: string;
    className?: string;
}) {
    return (
        <Link
            href={href ?? `/order-form?product=${product.id}`}
            className={cn('group block', className)}
        >
            <div className="relative aspect-[5/6] overflow-hidden rounded-3xl bg-card texture-lamp">
                <span
                    aria-hidden
                    className="border-line absolute inset-x-[14%] bottom-[9%] h-[7%] rounded-[50%] border border-dashed"
                />
                <img
                    src={productPicture(product)}
                    alt=""
                    loading="lazy"
                    draggable={false}
                    className="absolute inset-0 h-full w-full scale-[1.14] object-contain transition-transform duration-500 ease-out group-hover:-translate-y-1 group-hover:scale-[1.2]"
                />
            </div>
            <p className="mt-3 font-display text-xl leading-tight font-bold">
                {product.name}
            </p>
            <p className="text-sm text-muted-foreground">
                {formatRM(product.basePrice)} each
            </p>
        </Link>
    );
}
