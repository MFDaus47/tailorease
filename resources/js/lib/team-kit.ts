import type { DesignElement, TextElement } from '../types/designer';
import type { Panel } from './garment-template';
import { safeFrame } from './panel-space';

export type TeamKit = { name: string; number: string; fontFamily: string };

type Line = 'Name' | 'Number';

const isLine = (element: DesignElement, line: Line): element is TextElement =>
    element.type === 'text' &&
    element.panel === 'back' &&
    element.name === line;

/** The player already on the back, or null when there is none. */
export function teamKitOf(elements: DesignElement[]): TeamKit | null {
    const name = elements.find((element) => isLine(element, 'Name'));
    const number = elements.find((element) => isLine(element, 'Number'));
    const first = (number ?? name) as TextElement | undefined;

    return first
        ? {
              name: (name as TextElement | undefined)?.text ?? '',
              number: (number as TextElement | undefined)?.text ?? '',
              fontFamily: first.fontFamily,
          }
        : null;
}

/**
 * A player's name over their number, centred on the back. A shirt has one player, so doing it again changes
 * the lettering that is there, and keeps where it was moved to and how it was coloured.
 */
export function withTeamKit(
    elements: DesignElement[],
    kit: TeamKit,
    back: Panel,
    ink: string,
    newId: () => string,
): DesignElement[] {
    const frame = safeFrame(back);
    const name = kit.name.trim().toUpperCase();
    const number = kit.number.trim();
    // A long surname shrinks to stay inside the piece; roughly 0.62 of the size is the width of a letter.
    const nameSize = Math.round(
        Math.min(
            frame.width * 0.1,
            (frame.width * 0.9) / Math.max(name.length, 1) / 0.72,
        ),
    );
    const nameTop = back.heightMm * 0.2;
    const lines = [
        { line: 'Name', text: name, fontSize: nameSize, y: nameTop },
        {
            line: 'Number',
            text: number,
            fontSize: Math.round(frame.height * 0.3),
            y: nameTop + nameSize * 1.5,
        },
    ] as const;

    return lines.reduce<DesignElement[]>(
        (list, { line, text, fontSize, y }) => {
            const old = list.find((element) => isLine(element, line));

            if (!text) {
                return list.filter((element) => element !== old);
            }

            if (old) {
                const size =
                    line === 'Name' ? fontSize : (old as TextElement).fontSize;

                return list.map((element) =>
                    element === old
                        ? ({
                              ...old,
                              text,
                              fontFamily: kit.fontFamily,
                              fontSize: size,
                              height: size * 1.2,
                          } as TextElement)
                        : element,
                );
            }

            return [
                ...list,
                {
                    id: newId(),
                    type: 'text',
                    name: line,
                    units: 'mm',
                    panel: 'back',
                    x: frame.x,
                    y,
                    width: frame.width,
                    height: fontSize * 1.2,
                    rotation: 0,
                    opacity: 1,
                    locked: false,
                    visible: true,
                    scaleX: 1,
                    scaleY: 1,
                    text,
                    fontSize,
                    fontFamily: kit.fontFamily,
                    fontStyle: 'normal',
                    fontWeight: 'bold',
                    textDecoration: '',
                    fill: ink,
                    align: 'center',
                    letterSpacing: line === 'Name' ? 3 : 0,
                    lineHeight: 1,
                    curvature: 0,
                    stroke: '',
                    strokeWidth: 0,
                    shadowColor: '#000000',
                    shadowBlur: 0,
                    shadowOffsetX: 0,
                    shadowOffsetY: 0,
                    textTransform: 'none',
                } satisfies TextElement,
            ];
        },
        elements,
    );
}
