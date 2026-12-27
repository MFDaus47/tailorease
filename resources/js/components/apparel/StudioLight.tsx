import { Environment } from '@react-three/drei';
import { Component, Suspense } from 'react';
import type { ReactNode } from 'react';

/**
 * Lighting maps, served from this site: drei's presets would download them from a third party at run time.
 * They are 256 pixels wide, because cloth is too rough to reflect more than that.
 */
const MAPS = {
    city: '/hdri/city.hdr',
    studio: '/hdri/studio.hdr',
    sunset: '/hdri/sunset.hdr',
    dawn: '/hdri/dawn.hdr',
} as const;

export type Lighting = keyof typeof MAPS;

/** One light for every 3D shirt, so a colour looks the same in the designer, on the order form and in the shop. */
export default function StudioLight({ map = 'city' }: { map?: Lighting }) {
    return (
        <>
            <ambientLight intensity={1.6} />
            <directionalLight position={[2, 5, 3]} intensity={2.2} />
            <directionalLight position={[-2, -3, -2]} intensity={0.6} />
            <Optional>
                <Suspense fallback={null}>
                    <Environment files={MAPS[map]} />
                </Suspense>
            </Optional>
        </>
    );
}

/** The shirt shows without waiting for the map, and also when it cannot be loaded. */
class Optional extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}
