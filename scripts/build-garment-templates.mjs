import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "templates");

const n = (value) => Math.round(value * 10) / 10;

function frontOutline(w, h, neckW, neckDrop, neck) {
    const cx = w / 2;
    const hemX = w * 0.07;
    const underX = w * 0.05;
    const underY = h * 0.32;
    const shoulderX = w * 0.2;
    const shoulderY = h * 0.04;
    const neckY = h * 0.06;
    const neckL = cx - neckW / 2;
    const neckR = cx + neckW / 2;
    const neckCurve =
        neck === "v"
            ? `L ${n(cx)} ${n(neckY + neckDrop)} L ${n(neckR)} ${n(neckY)}`
            : `Q ${n(cx)} ${n(neckY + neckDrop)} ${n(neckR)} ${n(neckY)}`;

    return [
        `M ${n(hemX)} ${n(h)}`,
        `L ${n(underX)} ${n(underY)}`,
        `C ${n(underX + w * 0.045)} ${n(underY - h * 0.07)} ${n(shoulderX - w * 0.02)} ${n(shoulderY + h * 0.11)} ${n(shoulderX)} ${n(shoulderY)}`,
        `L ${n(neckL)} ${n(neckY)}`,
        neckCurve,
        `L ${n(w - shoulderX)} ${n(shoulderY)}`,
        `C ${n(w - shoulderX + w * 0.02)} ${n(shoulderY + h * 0.11)} ${n(w - underX - w * 0.045)} ${n(underY - h * 0.07)} ${n(w - underX)} ${n(underY)}`,
        `L ${n(w - hemX)} ${n(h)}`,
        "Z",
    ].join(" ");
}

function sleeveOutline(w, h) {
    const cuff = w * 0.16;

    return [
        `M ${n(cuff)} ${n(h)}`,
        `L ${n(w * 0.07)} ${n(h * 0.46)}`,
        `C ${n(w * 0.01)} ${n(h * 0.3)} ${n(w * 0.24)} ${n(h * 0.16)} ${n(w * 0.5)} ${n(h * 0.015)}`,
        `C ${n(w * 0.76)} ${n(h * 0.16)} ${n(w * 0.99)} ${n(h * 0.3)} ${n(w * 0.93)} ${n(h * 0.46)}`,
        `L ${n(w - cuff)} ${n(h)}`,
        "Z",
    ].join(" ");
}

function collarOutline(w, h) {
    return [
        `M ${n(w * 0.05)} ${n(h * 0.34)}`,
        `Q ${n(w / 2)} ${n(h * 0.02)} ${n(w * 0.95)} ${n(h * 0.34)}`,
        `L ${n(w * 0.86)} ${n(h * 0.96)}`,
        `Q ${n(w / 2)} ${n(h * 0.55)} ${n(w * 0.14)} ${n(h * 0.96)}`,
        "Z",
    ].join(" ");
}

const garments = [
    { id: "polo", label: "Polo", neck: "polo", sleeve: "short", collar: true, w: 540, h: 720, neckDrop: 100, neckW: 168 },
    { id: "collared_retro", label: "Collared retro", neck: "polo", sleeve: "short", collar: true, w: 560, h: 750, neckDrop: 108, neckW: 176 },
    { id: "collarless_short", label: "Collarless short", neck: "crew", sleeve: "short", collar: false, w: 560, h: 700, neckDrop: 72, neckW: 188 },
    { id: "collarless_long", label: "Collarless long", neck: "crew", sleeve: "long", collar: false, w: 560, h: 780, neckDrop: 72, neckW: 188 },
    { id: "vneck_jersey", label: "V-neck jersey", neck: "v", sleeve: "short", collar: false, w: 580, h: 760, neckDrop: 168, neckW: 190 },
    { id: "muslimah_long", label: "Muslimah", neck: "crew", sleeve: "long", collar: false, w: 640, h: 920, neckDrop: 48, neckW: 160 },
    { id: "mens_t_shirt", label: "Mens t-shirt", neck: "crew", sleeve: "short", collar: false, w: 560, h: 740, neckDrop: 80, neckW: 180 },
];

function panel(id, label, widthMm, heightMm, outline, target) {
    return {
        id,
        label,
        widthMm,
        heightMm,
        bleedMm: 10,
        safeMm: 12,
        outline,
        preview: { target },
    };
}

mkdirSync(root, { recursive: true });

for (const garment of garments) {
    const sleeve = garment.sleeve === "long"
        ? (garment.id === "muslimah_long" ? { w: 400, h: 740 } : { w: 420, h: 680 })
        : { w: 440, h: 250 };
    const panels = [
        panel("front", "Front", garment.w, garment.h, frontOutline(garment.w, garment.h, garment.neckW, garment.neckDrop, garment.neck), "atlasLeft"),
        panel("back", "Back", garment.w, garment.h, frontOutline(garment.w, garment.h, garment.neckW * 0.92, Math.max(36, garment.neckDrop * 0.4), "crew"), "atlasRight"),
        panel("sleeve_left", "Left sleeve", sleeve.w, sleeve.h, sleeveOutline(sleeve.w, sleeve.h), "none"),
        panel("sleeve_right", "Right sleeve", sleeve.w, sleeve.h, sleeveOutline(sleeve.w, sleeve.h), "none"),
    ];

    if (garment.collar) {
        panels.push(panel("collar", "Collar", 460, 110, collarOutline(460, 110), "mesh:Collar"));
    }

    const document = {
        id: garment.id,
        label: garment.label,
        modelPath: `/models/${garment.id}.glb`,
        size: "M",
        note: "Nominal adult pattern for placement and the print layout. It is not a graded sewing block.",
        panels,
    };

    writeFileSync(join(root, `${garment.id}.json`), `${JSON.stringify(document, null, 2)}\n`);
}
