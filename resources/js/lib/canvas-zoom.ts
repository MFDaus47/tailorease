/** True on a phone or tablet, where a finger does the work of the mouse. */
export const TOUCH =
    typeof window !== 'undefined' &&
    window.matchMedia('(pointer: coarse)').matches;

const MIN_ZOOM = 0.25;
/** Lower on a phone: Safari leaves a canvas of more than 16 million pixels blank. */
const MAX_ZOOM = TOUCH ? 4 : 6;

export function clampZoom(zoom: number): number {
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}
