import type { Camera, WebGLRenderer } from 'three';

export type PreviewRendererReport = {
    label: string;
    reportedAt: string;
    userAgent: string;
    window: {
        innerWidth: number;
        innerHeight: number;
        outerWidth: number;
        outerHeight: number;
    };
    screen: {
        width: number;
        height: number;
        devicePixelRatio: number;
        visualViewport: { width: number; height: number; scale: number } | null;
    };
    canvas: {
        clientWidth: number;
        clientHeight: number;
        width: number;
        height: number;
        drawingBufferWidth: number;
        drawingBufferHeight: number;
        cssWidth: string;
        cssHeight: string;
        rect: { width: number; height: number };
    };
    camera: {
        type: string;
        aspect: number | null;
        fov: number | null;
        near: number | null;
        far: number | null;
        position: number[];
    };
    renderer: {
        pixelRatio: number;
        outputColorSpace: string;
        toneMapping: number;
        toneMappingExposure: number;
        shadowMapEnabled: boolean;
        shadowMapType: number;
        capabilities: Record<string, unknown>;
    };
    webgl: {
        available: boolean;
        isWebGL2: boolean;
        vendor: string | null;
        renderer: string | null;
        version: string | null;
        shadingLanguage: string | null;
        samples: number | null;
        maxSamples: number | null;
        contextAttributes: WebGLContextAttributes | null;
        extensions: string[];
    };
    layout: Array<{
        tag: string;
        className: string;
        clientWidth: number;
        clientHeight: number;
        overflow: string;
        transform: string;
        position: string;
    }>;
    shaderErrors: string[];
};

const seen = new Set<string>();
const shaderErrors: string[] = [];
const hooked = new WeakSet<WebGLRenderer>();

function layoutChain(element: HTMLElement) {
    const chain: PreviewRendererReport['layout'] = [];
    let node: HTMLElement | null = element;

    for (let depth = 0; depth < 5 && node; depth += 1) {
        const style = getComputedStyle(node);
        chain.push({
            tag: node.tagName,
            className: String(node.className ?? '').slice(0, 140),
            clientWidth: node.clientWidth,
            clientHeight: node.clientHeight,
            overflow: `${style.overflowX} ${style.overflowY}`,
            transform: style.transform,
            position: style.position,
        });
        node = node.parentElement;
    }

    return chain;
}

function hookShaderErrors(gl: WebGLRenderer) {
    if (hooked.has(gl)) {
        return;
    }

    hooked.add(gl);
    const debug = (
        gl as WebGLRenderer & {
            debug?: {
                checkShaderErrors?: boolean;
                onShaderError?: (...args: unknown[]) => void;
            };
        }
    ).debug;

    if (!debug) {
        return;
    }

    debug.checkShaderErrors = true;
    const previous = debug.onShaderError;

    debug.onShaderError = (context, program, vertexShader, fragmentShader) => {
        const webgl = context as WebGLRenderingContext;
        const vertexLog = vertexShader
            ? webgl.getShaderInfoLog(vertexShader as WebGLShader)
            : '';
        const fragmentLog = fragmentShader
            ? webgl.getShaderInfoLog(fragmentShader as WebGLShader)
            : '';
        const programLog = program
            ? webgl.getProgramInfoLog(program as WebGLProgram)
            : '';
        const message =
            [vertexLog, fragmentLog, programLog].filter(Boolean).join('\n') ||
            'Shader compilation failed with an empty info log.';
        shaderErrors.push(message);
        console.error('[preview-renderer] shader error', message);
        previous?.(context, program, vertexShader, fragmentShader);
    };
}

/** Read the live canvas, camera, and WebGL context. Does not change how the shirt is drawn. */
export function reportPreviewRenderer(
    gl: WebGLRenderer,
    camera: Camera,
    label: string,
): PreviewRendererReport | null {
    // Debug telemetry: developers only. It must not read the visitor's GPU or screen in production.
    if (!import.meta.env.DEV) {
        return null;
    }

    hookShaderErrors(gl);
    const canvas = gl.domElement;
    const context = gl.getContext();
    const key = [
        label,
        canvas.clientWidth,
        canvas.clientHeight,
        window.devicePixelRatio,
        gl.getPixelRatio(),
    ].join(':');

    if (seen.has(key)) {
        return null;
    }

    seen.add(key);
    const debugRenderer = context.getExtension('WEBGL_debug_renderer_info');
    const parameter = (name: number) => {
        try {
            return String(context.getParameter(name) ?? '');
        } catch {
            return null;
        }
    };
    const capabilities = gl.capabilities as unknown as Record<string, unknown>;
    const perspective = camera as Camera & {
        aspect?: number;
        fov?: number;
        near?: number;
        far?: number;
    };
    const rect = canvas.getBoundingClientRect();
    const style = getComputedStyle(canvas);
    const visual = window.visualViewport;

    const report: PreviewRendererReport = {
        label,
        reportedAt: new Date().toISOString(),
        userAgent: navigator.userAgent,
        window: {
            innerWidth: window.innerWidth,
            innerHeight: window.innerHeight,
            outerWidth: window.outerWidth,
            outerHeight: window.outerHeight,
        },
        screen: {
            width: window.screen.width,
            height: window.screen.height,
            devicePixelRatio: window.devicePixelRatio,
            visualViewport: visual
                ? {
                      width: visual.width,
                      height: visual.height,
                      scale: visual.scale,
                  }
                : null,
        },
        canvas: {
            clientWidth: canvas.clientWidth,
            clientHeight: canvas.clientHeight,
            width: canvas.width,
            height: canvas.height,
            drawingBufferWidth: context.drawingBufferWidth,
            drawingBufferHeight: context.drawingBufferHeight,
            cssWidth: style.width,
            cssHeight: style.height,
            rect: { width: rect.width, height: rect.height },
        },
        camera: {
            type: camera.type,
            aspect: perspective.aspect ?? null,
            fov: perspective.fov ?? null,
            near: perspective.near ?? null,
            far: perspective.far ?? null,
            position: camera.position.toArray(),
        },
        renderer: {
            pixelRatio: gl.getPixelRatio(),
            outputColorSpace: gl.outputColorSpace,
            toneMapping: gl.toneMapping,
            toneMappingExposure: gl.toneMappingExposure,
            shadowMapEnabled: gl.shadowMap.enabled,
            shadowMapType: gl.shadowMap.type,
            capabilities: {
                isWebGL2: capabilities.isWebGL2,
                maxTextures: capabilities.maxTextures,
                maxTextureSize: capabilities.maxTextureSize,
                maxSamples: capabilities.maxSamples,
                precision: capabilities.precision,
                logarithmicDepthBuffer: capabilities.logarithmicDepthBuffer,
                reversedDepthBuffer: capabilities.reversedDepthBuffer,
            },
        },
        webgl: {
            available: !context.isContextLost(),
            isWebGL2:
                typeof WebGL2RenderingContext !== 'undefined' &&
                context instanceof WebGL2RenderingContext,
            vendor: debugRenderer
                ? parameter(debugRenderer.UNMASKED_VENDOR_WEBGL)
                : parameter(context.VENDOR),
            renderer: debugRenderer
                ? parameter(debugRenderer.UNMASKED_RENDERER_WEBGL)
                : parameter(context.RENDERER),
            version: parameter(context.VERSION),
            shadingLanguage: parameter(context.SHADING_LANGUAGE_VERSION),
            samples: (() => {
                try {
                    return Number(context.getParameter(context.SAMPLES) ?? 0);
                } catch {
                    return null;
                }
            })(),
            maxSamples: (() => {
                try {
                    return Number(context.getParameter(36183) ?? 0);
                } catch {
                    return null;
                }
            })(),
            contextAttributes: context.getContextAttributes(),
            extensions: context.getSupportedExtensions() ?? [],
        },
        layout: layoutChain(canvas),
        shaderErrors: shaderErrors.slice(),
    };

    const store = (window.__previewRendererReports ??= []);
    store.push(report);
    console.info('[preview-renderer]', report);

    return report;
}

declare global {
    interface Window {
        __previewRendererReports?: PreviewRendererReport[];
    }
}
