import { loadImage } from './designer-atlas';

/** Safari draws nothing on a canvas of more pixels than this. */
const MAX_PIXELS = 16_000_000;

/** Which way up a JPEG is, from the note its camera left: 1 is upright, 6 is a phone held upright. */
export function jpegOrientation(bytes: Uint8Array): number {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);

    if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) {
        return 1;
    }

    let at = 2;

    while (at + 10 <= view.byteLength) {
        const marker = view.getUint16(at);
        const length = view.getUint16(at + 2);

        // "Exif", then the note itself, written in the byte order of the camera.
        if (marker === 0xffe1 && view.getUint32(at + 4) === 0x45786966) {
            const note = at + 10;

            if (note + 8 > view.byteLength) {
                return 1;
            }

            const little = view.getUint16(note) === 0x4949;
            const fields = note + view.getUint32(note + 4, little);

            if (fields + 2 > view.byteLength) {
                return 1;
            }

            const count = view.getUint16(fields, little);

            for (let index = 0; index < count; index += 1) {
                const field = fields + 2 + index * 12;

                if (field + 12 > view.byteLength) {
                    return 1;
                }

                if (view.getUint16(field, little) === 0x0112) {
                    return view.getUint16(field + 8, little);
                }
            }

            return 1;
        }

        // Only notes stand before the picture data. Anything else means there was none about this.
        if ((marker & 0xfff0) !== 0xffe0) {
            return 1;
        }

        at += 2 + length;
    }

    return 1;
}

function isOnItsSide(src: string): boolean {
    if (!/^data:image\/jpe?g;base64,/.test(src)) {
        return false;
    }

    // The note comes first, so the start of the file is enough.
    const start = src.indexOf(',') + 1;
    const head = atob(src.slice(start, start + 65536));

    return (
        jpegOrientation(Uint8Array.from(head, (char) => char.charCodeAt(0))) > 1
    );
}

/**
 * A picture as the shop's print file needs it. A phone often stores a photo on its side with a note that says
 * which way is up. Browsers turn it, but the program that makes the .ai file does not, so it is turned here.
 * It is redrawn only for that, or to fit in the given width; any other picture stays as it was uploaded.
 */
export async function printPicture(
    src: string,
    maxWidth = Infinity,
): Promise<string> {
    if (!/^data:image\/(?!svg)/.test(src)) {
        return src;
    }

    const turn = isOnItsSide(src);

    if (!turn && maxWidth === Infinity) {
        return src;
    }

    const image = await loadImage(src);

    if (!image || (!turn && image.naturalWidth <= maxWidth)) {
        return src;
    }

    const { naturalWidth, naturalHeight } = image;
    const scale = Math.min(
        1,
        maxWidth / naturalWidth,
        Math.sqrt(MAX_PIXELS / (naturalWidth * naturalHeight)),
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(naturalHeight * scale));
    canvas
        .getContext('2d')
        ?.drawImage(image, 0, 0, canvas.width, canvas.height);

    return /^data:image\/jpe?g/.test(src)
        ? canvas.toDataURL('image/jpeg', 0.92)
        : canvas.toDataURL('image/png');
}
