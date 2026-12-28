/**
 * Just enough of the zip format for the two places that need it: opening an .xlsx (which is a zip of XML files)
 * and packing the print files of a team. The browser does the decompression itself, so no library is loaded.
 */

const END = 0x06054b50;
const ENTRY = 0x02014b50;
const LOCAL = 0x04034b50;

export type ZipEntry = { name: string; read: () => Promise<Uint8Array> };

/**
 * Lists a zip's files. Each is unpacked only when read, and never past `maxBytes`, so a small file that
 * unpacks into gigabytes cannot freeze the page.
 */
export function openZip(bytes: Uint8Array, maxBytes: number): ZipEntry[] {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = bytes.length - 22;

    // The index is found from the end, behind an optional comment of up to 64 KB.
    while (end >= 0 && view.getUint32(end, true) !== END) {
        end = end > bytes.length - 22 - 0xffff ? end - 1 : -1;
    }

    if (end < 0) {
        throw new Error('This is not a zip file.');
    }

    const entries: ZipEntry[] = [];
    const count = view.getUint16(end + 10, true);
    let at = view.getUint32(end + 16, true);

    for (let index = 0; index < count; index += 1) {
        if (view.getUint32(at, true) !== ENTRY) {
            throw new Error('This zip file is damaged.');
        }

        const method = view.getUint16(at + 10, true);
        const packed = view.getUint32(at + 20, true);
        const nameLength = view.getUint16(at + 28, true);
        const start = view.getUint32(at + 42, true);

        entries.push({
            name: new TextDecoder().decode(
                bytes.subarray(at + 46, at + 46 + nameLength),
            ),
            read: () => {
                if (view.getUint32(start, true) !== LOCAL) {
                    throw new Error('This zip file is damaged.');
                }

                const from =
                    start +
                    30 +
                    view.getUint16(start + 26, true) +
                    view.getUint16(start + 28, true);

                return unpack(
                    bytes.subarray(from, from + packed),
                    method,
                    maxBytes,
                );
            },
        });
        at +=
            46 +
            nameLength +
            view.getUint16(at + 30, true) +
            view.getUint16(at + 32, true);
    }

    return entries;
}

async function unpack(
    packed: Uint8Array,
    method: number,
    maxBytes: number,
): Promise<Uint8Array> {
    if (method === 0) {
        return packed;
    }

    if (method !== 8) {
        throw new Error('This zip file is packed in a way we cannot read.');
    }

    const reader = new Blob([packed as BlobPart])
        .stream()
        .pipeThrough(new DecompressionStream('deflate-raw'))
        .getReader();
    const parts: Uint8Array[] = [];
    let size = 0;

    for (;;) {
        const { done, value } = await reader.read();

        if (done) {
            break;
        }

        size += value.length;

        if (size > maxBytes) {
            await reader.cancel();

            throw new Error('This file is too big to open here.');
        }

        parts.push(value);
    }

    const whole = new Uint8Array(size);
    let at = 0;

    for (const part of parts) {
        whole.set(part, at);
        at += part.length;
    }

    return whole;
}

function crc32(bytes: Uint8Array): number {
    let crc = ~0;

    for (const byte of bytes) {
        crc ^= byte;

        for (let bit = 0; bit < 8; bit += 1) {
            crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
        }
    }

    return ~crc >>> 0;
}

/** Puts files in one zip without compressing them. Print files are already compressed inside. */
export function packZip(files: { name: string; bytes: Uint8Array }[]): Blob {
    const parts: BlobPart[] = [];
    const index: BlobPart[] = [];
    let offset = 0;
    let indexSize = 0;

    for (const { name, bytes } of files) {
        const label = new TextEncoder().encode(name);
        // The fields both headers share: version, UTF-8 names, stored, 1 Jan 1980, checksum, sizes, name length.
        const shared = new DataView(new ArrayBuffer(26));
        shared.setUint16(0, 20, true);
        shared.setUint16(2, 0x0800, true);
        shared.setUint16(8, 0x0021, true);
        shared.setUint32(10, crc32(bytes), true);
        shared.setUint32(14, bytes.length, true);
        shared.setUint32(18, bytes.length, true);
        shared.setUint16(22, label.length, true);

        const local = new DataView(new ArrayBuffer(4));
        local.setUint32(0, LOCAL, true);
        parts.push(
            local.buffer,
            shared.buffer,
            label as BlobPart,
            bytes as BlobPart,
        );

        const entry = new DataView(new ArrayBuffer(6));
        entry.setUint32(0, ENTRY, true);
        entry.setUint16(4, 20, true);
        const rest = new DataView(new ArrayBuffer(14));
        rest.setUint32(10, offset, true);
        index.push(entry.buffer, shared.buffer, rest.buffer, label as BlobPart);

        offset += 30 + label.length + bytes.length;
        indexSize += 46 + label.length;
    }

    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, END, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, indexSize, true);
    end.setUint32(16, offset, true);

    return new Blob([...parts, ...index, end.buffer], {
        type: 'application/zip',
    });
}
