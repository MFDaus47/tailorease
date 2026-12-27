import { describe, expect, it } from 'vitest';
import { jpegOrientation } from './print-picture';

/** The start of a JPEG whose camera wrote this orientation. */
function jpeg(orientation: number, little: boolean, before: number[] = []) {
    const short = (value: number) =>
        little ? [value & 255, value >> 8] : [value >> 8, value & 255];
    const long = (value: number) =>
        little ? [...short(value), 0, 0] : [0, 0, ...short(value)];
    const note = [
        ...(little ? [0x49, 0x49] : [0x4d, 0x4d]),
        ...short(42),
        ...long(8),
        ...short(2),
        // A field that comes first, as the camera's make does.
        ...[...short(0x010f), ...short(2), ...long(1), 0, 0, 0, 0],
        ...[...short(0x0112), ...short(3), ...long(1)],
        ...short(orientation),
        0,
        0,
    ];
    const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, ...note];

    return new Uint8Array([
        0xff,
        0xd8,
        ...before,
        0xff,
        0xe1,
        ...[(exif.length + 2) >> 8, (exif.length + 2) & 255],
        ...exif,
        0xff,
        0xdb,
        0,
        2,
    ]);
}

const JFIF = [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1];

describe('jpegOrientation', () => {
    it.each([1, 3, 6, 8])(
        'reads orientation %i in either byte order',
        (value) => {
            expect(jpegOrientation(jpeg(value, true))).toBe(value);
            expect(jpegOrientation(jpeg(value, false))).toBe(value);
        },
    );

    it('finds it behind another note', () => {
        expect(jpegOrientation(jpeg(6, true, [...JFIF, 0, 1, 0, 0]))).toBe(6);
    });

    it('takes a picture without the note as upright', () => {
        expect(
            jpegOrientation(
                new Uint8Array([
                    0xff, 0xd8, 0xff, 0xdb, 0, 67, 0, 1, 2, 3, 4, 5, 6, 7,
                ]),
            ),
        ).toBe(1);
        expect(
            jpegOrientation(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10])),
        ).toBe(1);
        expect(jpegOrientation(new Uint8Array([]))).toBe(1);
    });

    it('does not trip over a note that was cut off', () => {
        const whole = jpeg(6, true);

        for (let length = 0; length < whole.length; length += 1) {
            expect([1, 6]).toContain(
                jpegOrientation(whole.subarray(0, length)),
            );
        }
    });
});
