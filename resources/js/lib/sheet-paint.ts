import { ATLAS_SIZE, measureSheet } from '@/components/apparel/ShirtModel';
import type { PixelRect } from '@/components/apparel/ShirtModel';
import { paintWarpedHalf } from '@/lib/image-warp';
import type { Placement, SheetEdit } from '@/lib/sheet-edit';

type SheetSource = CanvasImageSource & { width: number; height: number };

const scratch = new Map<string, HTMLCanvasElement>();

export function renderSheet(
    image: SheetSource,
    boxes: { left: PixelRect; right: PixelRect },
    edit: SheetEdit,
    outputSize: number,
): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = outputSize;
    canvas.height = outputSize;
    const context = canvas.getContext('2d');

    if (!context) {
        return canvas;
    }

    paintTemplate(context, image, boxes, edit, outputSize);

    return canvas;
}

export function paintTemplate(
    context: CanvasRenderingContext2D,
    image: SheetSource,
    boxes: { left: PixelRect; right: PixelRect },
    edit: SheetEdit,
    outputSize: number,
) {
    const placed = takeScratch(outputSize);
    const placedContext = placed.getContext('2d', { willReadFrequently: true });

    if (!placedContext) {
        return;
    }

    const frameWidth = outputSize / 2;
    placedContext.fillStyle = '#ffffff';
    placedContext.fillRect(0, 0, outputSize, outputSize);
    paintHalf(placedContext, image, boxes.left, 0, edit.front, outputSize);
    paintHalf(
        placedContext,
        image,
        boxes.right,
        frameWidth,
        edit.back,
        outputSize,
    );

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, outputSize, outputSize);
    paintWarpedHalf(
        context,
        placed,
        0,
        frameWidth,
        outputSize,
        outputSize,
        'front',
        edit.pushes,
    );
    paintWarpedHalf(
        context,
        placed,
        frameWidth,
        frameWidth,
        outputSize,
        outputSize,
        'back',
        edit.pushes,
    );
}

export function measurePlacedSheet(
    image: SheetSource,
    crop: boolean,
): { left: PixelRect; right: PixelRect } {
    return measureSheet(image, crop);
}

function paintHalf(
    context: CanvasRenderingContext2D,
    image: SheetSource,
    content: PixelRect,
    frameX: number,
    placement: Placement,
    outputSize: number,
) {
    const frameWidth = outputSize / 2;
    const frameHeight = outputSize;
    const unit = outputSize / ATLAS_SIZE;
    const fillX = frameWidth / Math.max(content.width, 1);
    const fillY = frameHeight / Math.max(content.height, 1);

    context.save();
    context.beginPath();
    context.rect(frameX, 0, frameWidth, frameHeight);
    context.clip();
    context.translate(
        frameX + frameWidth / 2 + placement.panX * unit,
        frameHeight / 2 + placement.panY * unit,
    );
    context.scale(placement.scale, placement.scale);
    context.translate(-frameWidth / 2, -frameHeight / 2);
    context.drawImage(
        image,
        -content.x * fillX,
        -content.y * fillY,
        image.width * fillX,
        image.height * fillY,
    );
    context.restore();
}

function takeScratch(outputSize: number): HTMLCanvasElement {
    const key = String(outputSize);
    let canvas = scratch.get(key);

    if (!canvas) {
        canvas = document.createElement('canvas');
        scratch.set(key, canvas);
    }

    if (canvas.width !== outputSize || canvas.height !== outputSize) {
        canvas.width = outputSize;
        canvas.height = outputSize;
    }

    return canvas;
}
