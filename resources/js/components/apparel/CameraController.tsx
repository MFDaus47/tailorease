import { OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { ComponentProps } from 'react';

/** The side turned to the viewer. A new object turns the shirt back, also to the side it was last sent to. */
export type Facing = { side: 'front' | 'back' };

interface Props extends Omit<ComponentProps<typeof OrbitControls>, 'ref'> {
    facing: Facing;
}

const DISTANCE = 5;
/** Width over height of the widest garment, the one with long sleeves, seen from that distance. */
const WIDEST = 0.78;

/** Turning by hand, and the Front and Back buttons. One pair of controls: a second pair would double every drag. */
export default function CameraController({ facing, ...controls }: Props) {
    const camera = useThree((state) => state.camera);
    const aspect = useThree((state) => state.size.width / state.size.height);
    // A narrow view, as on a phone, steps back until both sleeves are in it.
    const distance = DISTANCE * Math.max(1, WIDEST / aspect);

    const controlsRef = useRef<any>(null);
    const shown = useRef<Facing>(null);

    useEffect(() => {
        if (!controlsRef.current) {
            return;
        }

        if (shown.current !== facing) {
            shown.current = facing;
            camera.position.set(0, 0, facing.side === 'front' ? 1 : -1);
            controlsRef.current.target.set(0, 0, 0);
        }

        camera.position.setLength(distance);
        controlsRef.current.update();
    }, [facing, camera, distance]);

    return <OrbitControls ref={controlsRef} enableDamping {...controls} />;
}
