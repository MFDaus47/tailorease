import type { DesignElement } from '../types/designer';
import type { PartColors } from './part-colors';

/** Everything one step can change, so undo puts the artwork and the colours back together. */
export type DesignStep = {
    elements: DesignElement[];
    shirtColor: string;
    partColors: PartColors;
};

type Timeline = DesignStep & {
    history: DesignStep[];
    historyIndex: number;
    opened: DesignStep;
    selectedId: string | null;
};

const MAX_STEPS = 50;

function sameValue(a: unknown, b: unknown): boolean {
    if (Object.is(a, b)) {
        return true;
    }

    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') {
        return false;
    }

    return Object.keys({ ...a, ...b }).every((key) =>
        sameValue(
            (a as Record<string, unknown>)[key],
            (b as Record<string, unknown>)[key],
        ),
    );
}

/** A text box is measured again each time its font is ready, so its height alone is not a change someone made. */
const settled = (element: DesignElement) =>
    element.type === 'text' ? { ...element, height: 0 } : element;

/** Elements are replaced, never edited in place, so most of a design compares by identity. */
function sameDesign(a: DesignStep, b: DesignStep): boolean {
    return (
        a.shirtColor === b.shirtColor &&
        sameValue(a.partColors, b.partColors) &&
        a.elements.length === b.elements.length &&
        a.elements.every(
            (element, index) =>
                element === b.elements[index] ||
                sameValue(settled(element), settled(b.elements[index])),
        )
    );
}

function stepOf(state: DesignStep, change: Partial<DesignStep>): DesignStep {
    return {
        elements: change.elements ?? state.elements,
        shirtColor: change.shirtColor ?? state.shirtColor,
        partColors: change.partColors ?? state.partColors,
    };
}

/** Make this the design as it was opened: undo cannot go past it, and it counts as nothing to lose. */
export function startFrom<S extends DesignStep & { selectedId: string | null }>(
    state: S,
    change: Partial<DesignStep> = {},
): S & Timeline {
    const step = stepOf(state, change);

    return {
        ...state,
        ...step,
        history: [step],
        historyIndex: 0,
        opened: step,
    };
}

/** Make a change and remember it. `sameStep` folds it into the newest step, so one drag is one undo. */
export function addStep<S extends Timeline>(
    state: S,
    change: Partial<DesignStep>,
    sameStep = false,
): S {
    const step = stepOf(state, change);

    // Leaving a text box without typing, or picking the colour already in use, is not something to undo.
    if (sameDesign(step, state.history[state.historyIndex])) {
        return { ...state, ...step };
    }

    const kept =
        state.historyIndex + (sameStep && state.historyIndex > 0 ? 0 : 1);
    const history = [...state.history.slice(0, kept), step].slice(-MAX_STEPS);

    return { ...state, ...step, history, historyIndex: history.length - 1 };
}

/** One step back (-1) or forward (1). */
export function moveStep<S extends Timeline>(state: S, by: -1 | 1): S {
    const historyIndex = state.historyIndex + by;
    const step = state.history[historyIndex];

    if (!step) {
        return state;
    }

    return {
        ...state,
        ...step,
        historyIndex,
        // Keep the selection when the element still exists, so a few undos do not lose your place.
        selectedId: step.elements.some(
            (element) => element.id === state.selectedId,
        )
            ? state.selectedId
            : null,
    };
}

/** Whether leaving now would lose something, also while a text box is still being typed in. */
export function hasChanged(state: Timeline): boolean {
    return !sameDesign(state, state.opened);
}
