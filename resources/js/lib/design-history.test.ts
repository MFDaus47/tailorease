import { describe, expect, it } from 'vitest';
import type { DesignElement } from '../types/designer';
import { addStep, hasChanged, moveStep, startFrom } from './design-history';

const art = (id: string, extra = {}) =>
    ({ id, type: 'text', text: id, ...extra }) as DesignElement;

const fresh = () =>
    startFrom({
        elements: [] as DesignElement[],
        shirtColor: '#1a1a2e',
        partColors: {},
        selectedId: null as string | null,
        zoom: 1,
    });

describe('undo in the design studio', () => {
    it('takes back a colour change', () => {
        const red = addStep(fresh(), { shirtColor: '#ff0000' });

        expect(red.historyIndex).toBe(1);
        expect(moveStep(red, -1).shirtColor).toBe('#1a1a2e');
        expect(moveStep(moveStep(red, -1), 1).shirtColor).toBe('#ff0000');
    });

    it('takes back a whole style at once: artwork, body and part colours', () => {
        const own = addStep(fresh(), { elements: [art('logo')] });
        const styled = addStep(own, {
            elements: [art('flames')],
            shirtColor: '#1f4e9c',
            partColors: { sleeves: '#ffffff' },
        });

        expect(moveStep(styled, -1)).toMatchObject({
            elements: [{ id: 'logo' }],
            shirtColor: '#1a1a2e',
            partColors: {},
        });
    });

    it('counts one drag of a colour picker as one step', () => {
        let state = addStep(fresh(), { shirtColor: '#110000' });

        for (const shade of ['#220000', '#330000', '#440000']) {
            state = addStep(state, { shirtColor: shade }, true);
        }

        expect(state.history).toHaveLength(2);
        expect(state.shirtColor).toBe('#440000');
        expect(moveStep(state, -1).shirtColor).toBe('#1a1a2e');
    });

    it('never folds a change into the starting point', () => {
        const state = addStep(fresh(), { shirtColor: '#ff0000' }, true);

        expect(moveStep(state, -1).shirtColor).toBe('#1a1a2e');
    });

    it('drops the undone steps once something new is made', () => {
        const two = addStep(addStep(fresh(), { shirtColor: '#111111' }), {
            shirtColor: '#222222',
        });
        const other = addStep(moveStep(two, -1), { shirtColor: '#333333' });

        expect(moveStep(other, 1)).toBe(other);
        expect(other.history.map((step) => step.shirtColor)).toEqual([
            '#1a1a2e',
            '#111111',
            '#333333',
        ]);
    });

    it('adds no step when nothing changed, and keeps what can be redone', () => {
        const typed = addStep(fresh(), { elements: [art('logo')] });
        const back = moveStep(
            addStep(typed, { elements: [art('logo', { text: 'Hi' })] }),
            -1,
        );
        const blurred = addStep(back, { elements: [art('logo')] });

        expect(blurred.history).toBe(back.history);
        expect(moveStep(blurred, 1).elements[0]).toMatchObject({ text: 'Hi' });
    });

    it('stops at both ends and keeps the last fifty steps', () => {
        let state = fresh();

        expect(moveStep(state, -1)).toBe(state);

        for (let i = 0; i < 80; i++) {
            state = addStep(state, { elements: [art(`el_${i}`)] });
        }

        expect(state.history).toHaveLength(50);
        expect(state.historyIndex).toBe(49);
        expect(moveStep(state, 1)).toBe(state);
        expect(moveStep(state, -1).elements[0].id).toBe('el_78');
    });

    it('keeps the selection only while the element is still there', () => {
        const added = {
            ...addStep(fresh(), { elements: [art('logo')] }),
            selectedId: 'logo',
        };
        const recoloured = addStep(added, { shirtColor: '#ffffff' });

        expect(moveStep(recoloured, -1).selectedId).toBe('logo');
        expect(moveStep(moveStep(recoloured, -1), -1).selectedId).toBeNull();
    });

    it('starts over from artwork that came with the page, with nothing before it to undo', () => {
        const opened = startFrom(addStep(fresh(), { shirtColor: '#ffffff' }), {
            elements: [art('sheet')],
        });

        expect(opened).toMatchObject({
            elements: [{ id: 'sheet' }],
            shirtColor: '#ffffff',
            historyIndex: 0,
            zoom: 1,
        });
        expect(opened.history).toHaveLength(1);
    });
});

describe('knowing whether there is work to lose', () => {
    it('is only so while the design differs from the one that was opened', () => {
        const opened = startFrom(fresh(), { elements: [art('logo')] });
        const moved = addStep(opened, { elements: [art('logo', { x: 5 })] });

        expect(hasChanged(opened)).toBe(false);
        expect(hasChanged(moved)).toBe(true);
        expect(hasChanged(moveStep(moved, -1))).toBe(false);
    });

    it('does not count a text box that was only measured again', () => {
        const opened = startFrom(fresh(), {
            elements: [art('logo', { height: 20 })],
        });

        expect(
            hasChanged({ ...opened, elements: [art('logo', { height: 24 })] }),
        ).toBe(false);
    });

    it('counts words that are still being typed', () => {
        const opened = startFrom(fresh(), { elements: [art('logo')] });

        expect(
            hasChanged({
                ...opened,
                elements: [art('logo', { text: 'Half a wo' })],
            }),
        ).toBe(true);
    });
});
