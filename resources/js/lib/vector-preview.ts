export type VectorPreview = {
    blob: Blob;
    url: string | null;
    pages: number;
    pageUrls: string[];
    /** What the server calls the uploaded file itself, so a design started from it can print from it. */
    original: string | null;
};

const VECTOR_EXTENSIONS = new Set(['ai', 'pdf', 'eps', 'svg']);

export function isVectorFile(file: File): boolean {
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';

    return VECTOR_EXTENSIONS.has(extension);
}

export type UploadProgress = {
    phase: 'upload' | 'prepare' | 'place';
    percent: number;
    label: string;
};

export async function rasterizeForPreview(
    file: File,
    onProgress?: (progress: UploadProgress) => void,
    signal?: AbortSignal,
): Promise<VectorPreview> {
    try {
        return await rasterizeOnServer(file, onProgress, signal);
    } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
            throw error;
        }

        if ((file.name.split('.').pop()?.toLowerCase() ?? '') === 'svg') {
            return {
                blob: await rasterizeSvgLocally(file),
                url: null,
                pages: 1,
                pageUrls: [],
                original: null,
            };
        }

        throw error instanceof Error
            ? error
            : new Error('This vector file could not be previewed.');
    }
}

async function rasterizeOnServer(
    file: File,
    onProgress?: (progress: UploadProgress) => void,
    signal?: AbortSignal,
): Promise<VectorPreview> {
    const { status, text } = await postDesignFile(file, onProgress, signal);
    const payload = readRasterPayload(text);

    if (status < 200 || status >= 300 || !payload.raster) {
        throw new Error(payload.message || 'This file could not be read.');
    }

    const image = await fetch(payload.raster);

    if (!image.ok) {
        throw new Error('The preview image could not be loaded.');
    }

    const pageUrls = (payload.rasters ?? []).filter((item) => item.length > 0);

    return {
        blob: await image.blob(),
        url: payload.raster,
        pages: payload.pages ?? (pageUrls.length > 0 ? pageUrls.length : 1),
        pageUrls: pageUrls.length > 0 ? pageUrls : [payload.raster],
        original: payload.original ?? null,
    };
}

async function rasterizeSvgLocally(file: File): Promise<Blob> {
    const text = await file.text();
    const blob = new Blob([text], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);

    try {
        const image = await loadImage(url);
        const width = Math.max(1, Math.min(2400, image.naturalWidth || 1200));
        const height = Math.max(
            1,
            Math.round(
                width *
                    ((image.naturalHeight || width) /
                        (image.naturalWidth || width)),
            ),
        );
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');

        if (!context) {
            throw new Error('The SVG could not be drawn.');
        }

        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, width, height);
        context.drawImage(image, 0, 0, width, height);

        const png = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
                (result) =>
                    result
                        ? resolve(result)
                        : reject(new Error('The SVG could not be drawn.')),
                'image/png',
            );
        });

        return png;
    } finally {
        URL.revokeObjectURL(url);
    }
}

function loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('The SVG could not be drawn.'));
        image.src = url;
    });
}

function readRasterPayload(text: string): {
    raster?: string;
    pages?: number;
    rasters?: string[];
    original?: string;
    message?: string;
} {
    const lines = text
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);

    for (const line of lines) {
        const event = parseEvent(line);

        if (!event) {
            continue;
        }

        if (event.event === 'error') {
            throw new Error(event.message || 'This file could not be read.');
        }

        if (event.event === 'done' && event.raster) {
            return event;
        }
    }

    try {
        return JSON.parse(text) as {
            raster?: string;
            pages?: number;
            rasters?: string[];
            original?: string;
            message?: string;
        };
    } catch {
        throw new Error(
            'This file is larger than the server can accept. It was not saved.',
        );
    }
}

function parseEvent(line: string): {
    event?: string;
    page?: number;
    pages?: number;
    done?: number;
    raster?: string;
    rasters?: string[];
    original?: string;
    message?: string;
} | null {
    try {
        return JSON.parse(line) as {
            event?: string;
            page?: number;
            pages?: number;
            done?: number;
            raster?: string;
            rasters?: string[];
            original?: string;
            message?: string;
        };
    } catch {
        return null;
    }
}

function postDesignFile(
    file: File,
    onProgress?: (progress: UploadProgress) => void,
    signal?: AbortSignal,
): Promise<{ status: number; text: string }> {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(new DOMException('The upload was cancelled.', 'AbortError'));

            return;
        }

        const body = new FormData();
        body.append('file', file);
        const request = new XMLHttpRequest();
        request.open('POST', '/designs/rasterize');
        request.withCredentials = true;
        request.setRequestHeader('Accept', 'application/x-ndjson');
        request.setRequestHeader('X-XSRF-TOKEN', csrfToken());
        request.setRequestHeader('X-Requested-With', 'XMLHttpRequest');

        const reportUpload = (loaded: number, total: number) => {
            const percent =
                total > 0
                    ? Math.min(100, Math.round((loaded / total) * 100))
                    : 0;
            onProgress?.({ phase: 'upload', percent, label: 'Uploading' });
        };

        let seen = 0;
        const readPrepare = () => {
            const fresh = request.responseText.slice(seen);
            const lines = fresh.split('\n');
            const incomplete = lines.pop() ?? '';
            seen = request.responseText.length - incomplete.length;

            for (const line of lines) {
                const event = parseEvent(line);

                if (!event || event.event !== 'prepare' || !event.pages) {
                    continue;
                }

                const done = event.done ?? 0;
                const pages = event.pages;
                onProgress?.({
                    phase: 'prepare',
                    percent: Math.round((done / pages) * 80),
                    label:
                        done >= pages
                            ? 'Preparing the preview'
                            : `Preparing page ${event.page ?? done + 1} of ${pages}`,
                });
            }
        };

        request.upload.onprogress = (event) => {
            reportUpload(
                event.loaded,
                event.lengthComputable ? event.total : file.size,
            );
        };
        request.upload.onload = () => {
            onProgress?.({
                phase: 'prepare',
                percent: 0,
                label: 'Preparing the preview',
            });
        };
        request.onprogress = () => readPrepare();
        request.onload = () => {
            readPrepare();
            resolve({ status: request.status, text: request.responseText });
        };
        request.onerror = () =>
            reject(new Error('This vector file could not be previewed.'));
        request.onabort = () =>
            reject(new DOMException('The upload was cancelled.', 'AbortError'));
        signal?.addEventListener('abort', () => request.abort(), {
            once: true,
        });
        request.send(body);
    });
}

function csrfToken(): string {
    const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);

    return match ? decodeURIComponent(match[1]) : '';
}
