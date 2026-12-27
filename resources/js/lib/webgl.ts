let able: boolean | null = null;

/** Whether this device can draw in 3D. It is tried once, because every try takes one of the few contexts a phone has. */
export function canDraw3d(): boolean {
    if (able === null) {
        const context = document.createElement('canvas').getContext('webgl2');
        able = context !== null;
        context?.getExtension('WEBGL_lose_context')?.loseContext();
    }

    return able;
}
