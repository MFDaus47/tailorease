import { useGSAP } from '@gsap/react';
import gsap from 'gsap';

gsap.registerPlugin(useGSAP);
// An entrance over a list finds nothing when the list is empty, which is fine.
gsap.config({ nullTargetWarn: false });

export function motionReduced(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export { gsap, useGSAP };
