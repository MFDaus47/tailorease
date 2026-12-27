import { clearColour, cutOut } from '../lib/cut-out';
import type { Rgb } from '../lib/cut-out';
import { loadImage } from '../lib/designer-atlas';

/**
 * Image processing utilities for Studio Pro:
 * - Background removal
 * - Vintage distress texture blending
 * - Color tint / duotone
 */

/** Large enough to print well, and small enough for a phone to work through. */
const MAX_SIDE = 3000;

/**
 * Makes the plain background of a picture see-through. With `inside`, the colour that was removed before,
 * it also goes from inside the logo. Gives back why not when there is nothing to remove.
 */
export async function removeBackground(
    imageSrc: string,
    inside?: Rgb,
): Promise<{ src: string; colour: Rgb } | 'clear' | 'busy'> {
    const image = await loadImage(imageSrc);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (!image || !context) {
        throw new Error('The picture could not be read.');
    }

    const scale = Math.min(
        1,
        MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight),
    );
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const picture = context.getImageData(0, 0, canvas.width, canvas.height);
    let colour = inside;

    if (colour) {
        clearColour(picture.data, colour);
    } else {
        const cut = cutOut(picture.data, canvas.width, canvas.height);

        if (cut.result !== 'removed') {
            return cut.result;
        }

        colour = cut.colour;
    }

    context.putImageData(picture, 0, 0);

    return { src: canvas.toDataURL('image/png'), colour };
}

export function applyVintageDistress(
    imageSrc: string,
    opacity: number = 0.35,
): Promise<string> {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'Anonymous';
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');

            if (!ctx) {
                return resolve(imageSrc);
            }

            ctx.drawImage(img, 0, 0);

            // Scratches grow with the picture, or they are too fine to see on a large photo.
            const unit = Math.max(
                1,
                Math.max(canvas.width, canvas.height) / 600,
            );
            ctx.save();
            ctx.globalCompositeOperation = 'destination-out';
            ctx.strokeStyle = `rgba(0,0,0,${opacity})`;
            ctx.lineWidth = 1.5 * unit;

            for (let i = 0; i < 45; i++) {
                const startX = Math.random() * canvas.width;
                const startY = Math.random() * canvas.height;
                const len = (15 + Math.random() * 35) * unit;
                const angle = Math.random() * Math.PI * 2;

                ctx.beginPath();
                ctx.moveTo(startX, startY);
                ctx.lineTo(
                    startX + Math.cos(angle) * len,
                    startY + Math.sin(angle) * len,
                );
                ctx.stroke();
            }

            // Add noise speckles
            for (let i = 0; i < 150; i++) {
                const x = Math.random() * canvas.width;
                const y = Math.random() * canvas.height;
                const r = (0.8 + Math.random() * 1.5) * unit;
                ctx.beginPath();
                ctx.arc(x, y, r, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.restore();
            resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => resolve(imageSrc);
        img.src = imageSrc;
    });
}

export function colorizeImage(
    imageSrc: string,
    colorHex: string,
): Promise<string> {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'Anonymous';
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');

            if (!ctx) {
                return resolve(imageSrc);
            }

            ctx.drawImage(img, 0, 0);
            ctx.globalCompositeOperation = 'source-in';
            ctx.fillStyle = colorHex;
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => resolve(imageSrc);
        img.src = imageSrc;
    });
}
