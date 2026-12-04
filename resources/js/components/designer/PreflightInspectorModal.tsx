import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { loadImage } from '../../lib/designer-atlas';
import { ensureFonts, textFamilies } from '../../lib/designer-fonts';
import { layoutText } from '../../lib/element-render';
import type { GarmentTemplate, Panel } from '../../lib/garment-template';
import { legacyToMm, panelFor } from '../../lib/panel-space';
import { elementOnPanel } from '../../lib/production-doc';
import type {
    DesignElement,
    ImageElement,
    ProductType,
    ShapeElement,
    TextElement,
} from '../../types/designer';

interface PreflightInspectorModalProps {
    elements: DesignElement[];
    template: GarmentTemplate | null;
    productType: ProductType;
    shirtColor: string;
    onClose: () => void;
    onFocusElement?: (id: string) => void;
}

type Finding = {
    level: 'fail' | 'warn' | 'info';
    title: string;
    detail: string;
    elementId?: string;
    piece?: string;
};

const MIN_TEXT_MM = 4;
const MIN_LINE_MM = 0.3;

function luminance(hex: string): number | null {
    const clean = hex.replace('#', '');

    if (!/^[0-9a-f]{6}$/i.test(clean)) {
        return null;
    }

    const channel = (offset: number) => {
        const value = parseInt(clean.substring(offset, offset + 2), 16) / 255;

        return value <= 0.03928
            ? value / 12.92
            : ((value + 0.055) / 1.055) ** 2.4;
    };

    return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

function contrast(a: string, b: string): number | null {
    const la = luminance(a);
    const lb = luminance(b);

    if (la === null || lb === null) {
        return null;
    }

    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Share of sample points across the element that sit outside the cut outline. */
function outsideShare(element: DesignElement, panel: Panel): number {
    const context = document.createElement('canvas').getContext('2d');

    if (!context) {
        return 0;
    }

    const outline = new Path2D(panel.outline);
    const centreX = element.x + element.width / 2;
    const centreY = element.y + element.height / 2;
    const angle = ((element.rotation || 0) * Math.PI) / 180;
    let outside = 0;
    let total = 0;

    for (let row = 0; row <= 4; row += 1) {
        for (let column = 0; column <= 4; column += 1) {
            const dx = (column / 4 - 0.5) * element.width;
            const dy = (row / 4 - 0.5) * element.height;
            const x = centreX + dx * Math.cos(angle) - dy * Math.sin(angle);
            const y = centreY + dx * Math.sin(angle) + dy * Math.cos(angle);

            total += 1;

            if (!context.isPointInPath(outline, x, y)) {
                outside += 1;
            }
        }
    }

    return outside / total;
}

async function inspect(
    template: GarmentTemplate,
    elements: DesignElement[],
    shirtColor: string,
): Promise<Finding[]> {
    await ensureFonts(textFamilies(elements));
    const findings: Finding[] = [];

    for (const panel of template.panels) {
        const onPiece = elements.filter(
            (element) => element.visible && elementOnPanel(element, panel.id),
        );

        if (onPiece.length === 0 && ['front', 'back'].includes(panel.id)) {
            findings.push({
                level: 'info',
                title: `${panel.label} is blank`,
                detail: 'Nothing is placed here, so it prints as the plain garment colour.',
                piece: panel.label,
            });
        }
    }

    for (const source of elements) {
        if (!source.visible) {
            continue;
        }

        const panel = panelFor(source, template);
        const element = legacyToMm(source, panel);
        const base = { elementId: source.id, piece: panel.label };
        const name = source.name || source.type;
        const measured =
            element.type === 'text'
                ? {
                      ...element,
                      height: layoutText(element as TextElement).height,
                  }
                : element;
        const share = outsideShare(measured, panel);

        if (share >= 0.999) {
            findings.push({
                ...base,
                level: 'fail',
                title: `${name} is outside the cut line`,
                detail: `It sits entirely off the ${panel.label.toLowerCase()} piece and will not appear on the garment.`,
            });
        } else if (share > 0) {
            findings.push({
                ...base,
                level: 'warn',
                title: `${name} runs past the cut line`,
                detail: `About ${Math.round(share * 100)}% of it falls outside the ${panel.label.toLowerCase()} outline and will be trimmed away.`,
            });
        }

        if (element.type === 'image') {
            const image = await loadImage((element as ImageElement).src);

            if (image) {
                const dpi =
                    image.naturalWidth / Math.max(element.width / 25.4, 0.1);

                if (dpi < 100) {
                    findings.push({
                        ...base,
                        level: 'fail',
                        title: `${name} is very low resolution`,
                        detail: `About ${Math.round(dpi)} DPI at this size. It will print soft. Use a larger file or make it smaller.`,
                    });
                } else if (dpi < 150) {
                    findings.push({
                        ...base,
                        level: 'warn',
                        title: `${name} may print soft`,
                        detail: `About ${Math.round(dpi)} DPI at this size. 150 DPI or more is safer.`,
                    });
                }
            }
        }

        if (element.type === 'text') {
            const text = element as TextElement;

            if (text.fontSize < MIN_TEXT_MM) {
                findings.push({
                    ...base,
                    level: 'warn',
                    title: `${name} is very small`,
                    detail: `${text.fontSize.toFixed(1)} mm type is under about 11 pt and may not hold detail when printed.`,
                });
            }

            const ratio = contrast(text.fill, shirtColor);

            if (ratio !== null && ratio < 1.6) {
                findings.push({
                    ...base,
                    level: 'warn',
                    title: `${name} is hard to read`,
                    detail: 'Its colour is almost the same as the shirt colour.',
                });
            }

            if (
                'fonts' in document &&
                !document.fonts.check(`16px "${text.fontFamily}"`)
            ) {
                findings.push({
                    ...base,
                    level: 'warn',
                    title: `${name} uses a font that did not load`,
                    detail: `${text.fontFamily} was replaced by a fallback, so the printed type may differ.`,
                });
            }
        }

        if (element.type === 'line' && element.strokeWidth < MIN_LINE_MM) {
            findings.push({
                ...base,
                level: 'warn',
                title: `${name} is a hairline`,
                detail: `${element.strokeWidth} mm is thinner than most print methods can hold.`,
            });
        }

        if (element.type === 'shape') {
            const shape = element as ShapeElement;
            const ratio = contrast(shape.fill, shirtColor);

            if (
                shape.fill !== 'transparent' &&
                ratio !== null &&
                ratio < 1.15 &&
                !(shape.strokeWidth > 0)
            ) {
                findings.push({
                    ...base,
                    level: 'warn',
                    title: `${name} blends into the shirt`,
                    detail: 'Its fill matches the shirt colour, so it will not show.',
                });
            }
        }
    }

    return findings;
}

const ICONS = {
    fail: <XCircle size={16} className="text-red-400" />,
    warn: <AlertTriangle size={16} className="text-amber-400" />,
    info: <Info size={16} className="text-sky-400" />,
};

export default function PreflightInspectorModal({
    elements,
    template,
    productType,
    shirtColor,
    onClose,
    onFocusElement,
}: PreflightInspectorModalProps) {
    const [findings, setFindings] = useState<Finding[] | null>(null);

    useEffect(() => {
        let live = true;

        if (!template) {
            return;
        }

        void inspect(template, elements, shirtColor)
            .then((result) => live && setFindings(result))
            .catch(() => live && setFindings([]));

        return () => {
            live = false;
        };
    }, [elements, template, shirtColor]);

    const counts = {
        fail:
            findings?.filter((finding) => finding.level === 'fail').length ?? 0,
        warn:
            findings?.filter((finding) => finding.level === 'warn').length ?? 0,
    };
    const elementCount = elements.filter((element) => element.visible).length;
    const verdict =
        findings === null
            ? 'Checking…'
            : counts.fail > 0
              ? 'Needs fixing'
              : counts.warn > 0
                ? 'Review warnings'
                : 'Ready to print';

    const basePrices: Record<ProductType, number> = {
        tshirt: 25,
        hoodie: 65,
        polo: 38,
        jersey: 45,
    };
    const baseGarmentPrice = basePrices[productType] || 25;
    const printComplexityCost = Math.min(20, elementCount * 3.5);
    const estimatedUnitCost = baseGarmentPrice + printComplexityCost;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
            role="dialog"
            aria-label="Production pre-flight"
        >
            <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/40 px-6 py-4">
                    <div className="flex items-center gap-2">
                        <span className="text-xl">🏁</span>
                        <div>
                            <h2 className="text-base font-bold text-slate-100">
                                Production Pre-Flight Inspector
                            </h2>
                            <p className="text-xs text-slate-400">
                                Checks every piece against its cut line, then
                                estimates the unit cost.
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        aria-label="Close"
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-400 transition-colors hover:bg-slate-700 hover:text-slate-200"
                    >
                        ✕
                    </button>
                </div>

                <div className="space-y-5 overflow-y-auto p-6">
                    <div className="grid grid-cols-3 gap-3">
                        <div className="flex flex-col gap-1 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                            <span className="text-xs font-semibold text-slate-400">
                                Verdict
                            </span>
                            <span
                                className={`text-sm font-bold ${counts.fail > 0 ? 'text-red-300' : counts.warn > 0 ? 'text-amber-300' : 'text-emerald-300'}`}
                            >
                                {verdict}
                            </span>
                        </div>
                        <div className="flex flex-col gap-1 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                            <span className="text-xs font-semibold text-slate-400">
                                Problems
                            </span>
                            <span className="text-sm font-bold text-slate-100">
                                {counts.fail}
                            </span>
                        </div>
                        <div className="flex flex-col gap-1 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                            <span className="text-xs font-semibold text-slate-400">
                                Warnings
                            </span>
                            <span className="text-sm font-bold text-slate-100">
                                {counts.warn}
                            </span>
                        </div>
                    </div>

                    <div className="space-y-2">
                        {findings === null && (
                            <p className="text-sm text-slate-400">
                                Checking the artwork…
                            </p>
                        )}
                        {findings?.length === 0 && (
                            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-200">
                                <CheckCircle2 size={16} /> Everything sits
                                inside its cut line, and nothing looks too
                                small, too soft, or too faint.
                            </div>
                        )}
                        {findings?.map((finding, index) => (
                            <button
                                key={`${finding.elementId ?? 'piece'}-${index}`}
                                type="button"
                                disabled={!finding.elementId || !onFocusElement}
                                onClick={() => {
                                    if (finding.elementId) {
                                        onFocusElement?.(finding.elementId);
                                        onClose();
                                    }
                                }}
                                className="flex w-full items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-left transition-colors enabled:hover:border-indigo-500/50"
                            >
                                <span className="mt-0.5 shrink-0">
                                    {ICONS[finding.level]}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-semibold text-slate-100">
                                        {finding.title}
                                        {finding.piece && (
                                            <span className="ml-2 text-[10px] font-bold tracking-wide text-slate-500 uppercase">
                                                {finding.piece}
                                            </span>
                                        )}
                                    </span>
                                    <span className="block text-xs text-slate-400">
                                        {finding.detail}
                                    </span>
                                </span>
                            </button>
                        ))}
                    </div>

                    <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                        <span className="block text-xs font-bold tracking-wider text-indigo-300 uppercase">
                            Estimated unit cost
                        </span>
                        <div className="space-y-2 text-xs">
                            <div className="flex justify-between text-slate-400">
                                <span>
                                    Base garment ({productType.toUpperCase()})
                                </span>
                                <span className="font-semibold text-slate-200">
                                    RM {baseGarmentPrice.toFixed(2)}
                                </span>
                            </div>
                            <div className="flex justify-between text-slate-400">
                                <span>
                                    Print application ({elementCount} artwork
                                    layers)
                                </span>
                                <span className="font-semibold text-slate-200">
                                    RM {printComplexityCost.toFixed(2)}
                                </span>
                            </div>
                            <div className="flex justify-between border-t border-slate-800 pt-2 text-sm font-bold text-slate-100">
                                <span>Estimated unit price</span>
                                <span className="text-base text-indigo-400">
                                    RM {estimatedUnitCost.toFixed(2)} / pc
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end">
                        <button
                            onClick={onClose}
                            className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white shadow-md transition-all hover:bg-indigo-500"
                        >
                            Done &amp; return to studio
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
