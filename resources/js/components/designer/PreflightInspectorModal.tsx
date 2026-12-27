import {
    AlertTriangle,
    CheckCircle2,
    ClipboardCheck,
    Info,
    XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { recipeFor } from '../../lib/backgrounds/recipe';
import { blend, fadeAt } from '../../lib/backgrounds/render';
import { loadImage } from '../../lib/designer-atlas';
import { ensureFonts, textFamilies } from '../../lib/designer-fonts';
import { coversPanel } from '../../lib/designer-upload';
import { layoutText } from '../../lib/element-render';
import type { GarmentTemplate, Panel } from '../../lib/garment-template';
import { legacyToMm, panelFor } from '../../lib/panel-space';
import { panelColor } from '../../lib/part-colors';
import type { PartColors } from '../../lib/part-colors';
import { elementOnPanel } from '../../lib/production-doc';
import type {
    BackgroundElement,
    DesignElement,
    ImageElement,
    ShapeElement,
    TextElement,
} from '../../types/designer';

interface PreflightInspectorModalProps {
    elements: DesignElement[];
    template: GarmentTemplate | null;
    shirtColor: string;
    partColors?: PartColors;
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

/**
 * Where the letters actually are. A text box is often wider than its words, and centred or right-aligned
 * words sit in the middle or at the far edge of it, so the empty part of the box is not checked.
 * A turned box is kept whole, because narrowing it would move its pivot.
 */
function inkBox(text: TextElement): TextElement {
    const layout = layoutText(text);

    if (text.rotation) {
        return { ...text, height: layout.height };
    }

    const width = Math.min(text.width, layout.width);
    const free = text.width - width;
    const shift =
        text.align === 'left' ? 0 : text.align === 'right' ? free : free / 2;

    return { ...text, x: text.x + shift, width, height: layout.height };
}

export async function inspect(
    template: GarmentTemplate,
    elements: DesignElement[],
    shirtColor: string,
    partColors?: PartColors,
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

    const background = elements.find(
        (element): element is BackgroundElement =>
            element.type === 'background' && element.visible,
    );

    for (const source of elements) {
        // A background covers whole pieces on purpose, so none of these checks are about it.
        if (!source.visible || source.type === 'background') {
            continue;
        }

        const panel = panelFor(source, template);
        const element = legacyToMm(source, panel);
        const base = { elementId: source.id, piece: panel.label };
        const name = source.name || source.type;
        const measured =
            element.type === 'text' ? inkBox(element as TextElement) : element;
        const share = coversPanel(element, panel)
            ? 0
            : outsideShare(measured, panel);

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

        // The shop prints imported art from the customer's own file, so its light picture says nothing about it.
        if (element.type === 'image' && !(element as ImageElement).origin) {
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

            const ratio = contrast(
                text.fill,
                panelColor(panel.id, shirtColor, partColors),
            );

            if (ratio !== null && ratio < 1.6) {
                findings.push({
                    ...base,
                    level: 'warn',
                    title: `${name} is hard to read`,
                    detail: 'Its colour is almost the same as the shirt colour.',
                });
            } else if (
                background &&
                elementOnPanel(background, panel.id) &&
                !(text.stroke && (text.strokeWidth ?? 0) > 0)
            ) {
                const height =
                    (measured.y + measured.height / 2) / panel.heightMm;
                const worn = recipeFor(background, panel.id);
                const behind = blend(
                    panelColor(panel.id, shirtColor, partColors),
                    worn.colors[0],
                    worn.strength * fadeAt(worn, height),
                );
                const over = contrast(text.fill, behind);

                if (over !== null && over < 1.6) {
                    findings.push({
                        ...base,
                        level: 'warn',
                        title: `${name} gets lost in the background`,
                        detail: 'Its colour is almost the same as the pattern behind it. Change one of them, or give the text an outline.',
                    });
                }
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
            const ratio = contrast(
                shape.fill,
                panelColor(panel.id, shirtColor, partColors),
            );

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
    fail: <XCircle size={16} className="text-late" />,
    warn: <AlertTriangle size={16} className="text-you" />,
    info: <Info size={16} className="text-shop" />,
};

export default function PreflightInspectorModal({
    elements,
    template,
    shirtColor,
    partColors,
    onClose,
    onFocusElement,
}: PreflightInspectorModalProps) {
    const [findings, setFindings] = useState<Finding[] | null>(null);

    useEffect(() => {
        let live = true;

        if (!template) {
            return;
        }

        void inspect(template, elements, shirtColor, partColors)
            .then((result) => live && setFindings(result))
            .catch(() => live && setFindings([]));

        return () => {
            live = false;
        };
    }, [elements, template, shirtColor, partColors]);

    useEffect(() => {
        const close = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };

        window.addEventListener('keydown', close);

        return () => window.removeEventListener('keydown', close);
    }, [onClose]);

    const counts = {
        fail:
            findings?.filter((finding) => finding.level === 'fail').length ?? 0,
        warn:
            findings?.filter((finding) => finding.level === 'warn').length ?? 0,
    };
    const verdict =
        findings === null
            ? 'Checking…'
            : counts.fail > 0
              ? 'Needs fixing'
              : counts.warn > 0
                ? 'Review the warnings'
                : 'No issues found';

    return (
        <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            role="dialog"
            aria-label="Print check"
        >
            <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-2xl">
                <div className="flex items-center justify-between border-b border-border px-6 py-4">
                    <div className="flex items-center gap-3">
                        <ClipboardCheck
                            size={20}
                            className="text-brass"
                            aria-hidden="true"
                        />
                        <div>
                            <h2 className="text-lg text-foreground">
                                Print check
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                Every piece is checked against its cut line.
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        aria-label="Close"
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary text-muted-foreground transition-colors hover:text-foreground"
                    >
                        ✕
                    </button>
                </div>

                <div className="space-y-5 overflow-y-auto p-6">
                    <div className="grid grid-cols-3 gap-3">
                        <div className="flex flex-col gap-1 rounded-xl border border-border bg-secondary p-3.5">
                            <span className="text-xs font-semibold text-muted-foreground">
                                Result
                            </span>
                            <span
                                className={`text-sm font-bold ${counts.fail > 0 ? 'text-late' : counts.warn > 0 ? 'text-you' : 'text-done'}`}
                            >
                                {verdict}
                            </span>
                        </div>
                        <div className="flex flex-col gap-1 rounded-xl border border-border bg-secondary p-3.5">
                            <span className="text-xs font-semibold text-muted-foreground">
                                To fix
                            </span>
                            <span className="text-sm font-bold text-foreground">
                                {counts.fail}
                            </span>
                        </div>
                        <div className="flex flex-col gap-1 rounded-xl border border-border bg-secondary p-3.5">
                            <span className="text-xs font-semibold text-muted-foreground">
                                To review
                            </span>
                            <span className="text-sm font-bold text-foreground">
                                {counts.warn}
                            </span>
                        </div>
                    </div>

                    <div className="space-y-2">
                        {findings === null && (
                            <p className="text-sm text-muted-foreground">
                                Checking the artwork…
                            </p>
                        )}
                        {findings?.length === 0 && (
                            <div className="flex items-center gap-2 rounded-xl border border-done/40 bg-done-bg p-3 text-sm text-done">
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
                                className="flex w-full items-start gap-3 rounded-xl border border-border bg-secondary p-3 text-left transition-colors enabled:hover:border-primary/60"
                            >
                                <span className="mt-0.5 shrink-0">
                                    {ICONS[finding.level]}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-semibold text-foreground">
                                        {finding.title}
                                        {finding.piece && (
                                            <span className="ml-2 text-xs font-medium text-muted-foreground">
                                                {finding.piece}
                                            </span>
                                        )}
                                    </span>
                                    <span className="block text-xs text-muted-foreground">
                                        {finding.detail}
                                    </span>
                                </span>
                            </button>
                        ))}
                    </div>

                    <div className="flex justify-end">
                        <button
                            onClick={onClose}
                            className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-all hover:brightness-110"
                        >
                            Back to the design
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
