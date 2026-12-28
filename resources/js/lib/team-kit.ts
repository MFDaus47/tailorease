import letterWidths from '../data/kit-letter-widths.json';
import type { DesignElement, TextElement } from '../types/designer';
import type { Panel } from './garment-template';
import { flattenPath } from './outline-geometry';
import { safeFrame } from './panel-space';

export type TeamKit = { name: string; number: string; fontFamily: string };

/** What stands on the back of a team design until each player's own lettering takes its place. */
export const SAMPLE_KIT: TeamKit = {
    name: 'PLAYER',
    number: '10',
    fontFamily: 'Bebas Neue',
};

type Line = 'Name' | 'Number';

const isLine = (element: DesignElement, line: Line): element is TextElement =>
    element.type === 'text' &&
    element.panel === 'back' &&
    element.name === line;

/** Which part of the sample player a text on the back is, or null for any other element. */
export function kitLineOf(element: DesignElement): 'name' | 'number' | null {
    return isLine(element, 'Name')
        ? 'name'
        : isLine(element, 'Number')
          ? 'number'
          : null;
}

/** A browser and the print tool do not measure letters exactly alike, so leave a hair of room. */
const FIT = 0.98;

/** How much of the cloth a name may span. The rest keeps it off the armhole seams. */
const CLOTH_SHARE = 0.75;

/**
 * How wide a player's lettering may be, in millimetres. The back is cut in at the armholes, right where a name
 * sits, so the box the sample was drawn in can be wider than the cloth.
 */
export function letterRoom(
    sample: Pick<TextElement, 'x' | 'y' | 'width' | 'height'>,
    back: Panel | null,
): number {
    const outline = back ? flattenPath(back.outline ?? '') : [];
    const middle = sample.x + sample.width / 2;
    let room = sample.width;

    for (const share of [0, 0.25, 0.5, 0.75, 1]) {
        const y = sample.y + sample.height * share;

        outline.forEach((from, index) => {
            const to = outline[(index + 1) % outline.length];

            if ((from.y - y) * (to.y - y) < 0) {
                const x =
                    from.x + ((to.x - from.x) * (y - from.y)) / (to.y - from.y);
                room = Math.min(room, Math.abs(x - middle) * 2 * CLOTH_SHARE);
            }
        });
    }

    return room;
}

/** The largest size, up to the sample's own, at which the text stays on one line inside its room. */
export function fitLetters(
    text: string,
    family: string,
    size: number,
    room: number,
    spacing: number,
): number {
    const table = letterWidths as Record<string, Record<string, number>>;
    const widths = table[family] ?? table.Inter;
    const letters = [...text];
    const ems = letters.reduce((sum, letter) => sum + (widths[letter] ?? 1), 0);

    return ems > 0 && room > 0
        ? Math.min(
              size,
              Math.max(
                  size * 0.1,
                  ((room - spacing * letters.length) * FIT) / ems,
              ),
          )
        : size;
}

/**
 * The design with a player from the team list in place of the sample. A long name gets smaller to stay on one
 * line, and a player without a name or a number has none on the shirt. App\Support\PlayerSheet does the same to
 * the print file. Change the two together.
 */
export function withPlayer(
    elements: DesignElement[],
    player: { name: string; number: string },
    back: Panel | null,
): DesignElement[] {
    return elements.flatMap((element) => {
        const line = kitLineOf(element);

        if (line === null) {
            return [element];
        }

        const sample = element as TextElement;
        const text =
            line === 'name'
                ? player.name.trim().toUpperCase()
                : player.number.trim();

        if (!text) {
            return [];
        }

        const fontSize = fitLetters(
            text,
            sample.fontFamily,
            sample.fontSize,
            letterRoom(sample, back),
            sample.letterSpacing || 0,
        );

        return [
            {
                ...sample,
                text,
                fontSize,
                height: fontSize * (sample.lineHeight || 1.2),
            },
        ];
    });
}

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
