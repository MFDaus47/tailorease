/** In place of the 3D shirt, on a device that cannot draw one: the design on the pieces, laid flat. */
export default function FlatShirt({ designUrl }: { designUrl: string | null }) {
    return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="max-w-sm text-sm font-medium text-foreground">
                This device can&rsquo;t show the shirt in 3D
                {designUrl ? ', so here are its pieces laid flat.' : '.'}
            </p>
            {designUrl && (
                <img
                    src={designUrl}
                    alt="The pieces of the shirt with the design on them"
                    className="min-h-0 max-w-full rounded-lg object-contain"
                />
            )}
        </div>
    );
}
