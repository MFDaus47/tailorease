import { Component, lazy, Suspense } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import FlatShirt from './FlatShirt';

const ShirtViewer = lazy(() => import('./ShirtViewer'));

/**
 * The 3D shirt for pages that work without it. Its drawing code is about 1 MB, more than the rest of the order form
 * together, so it is fetched when the shirt is first shown and not with the page.
 */
export default function ShirtPreview(
    props: ComponentProps<typeof ShirtViewer>,
) {
    return (
        <NotLoaded fallback={<FlatShirt designUrl={props.designUrl} />}>
            <Suspense
                fallback={
                    <div
                        role="status"
                        className="mt-4 flex h-[500px] w-full items-center justify-center rounded-lg border bg-muted/40 text-sm text-muted-foreground"
                    >
                        Getting the shirt ready
                    </div>
                }
            >
                <ShirtViewer {...props} />
            </Suspense>
        </NotLoaded>
    );
}

/** The connection can drop between the page and the shirt. The form around it has to survive that. */
class NotLoaded extends Component<
    { fallback: ReactNode; children: ReactNode },
    { failed: boolean }
> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        return this.state.failed ? this.props.fallback : this.props.children;
    }
}
