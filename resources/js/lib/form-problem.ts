/**
 * After a refused form, go to the first field with a problem. On a phone the button sits a screen below the first
 * fields, so without this a refusal looks like a button that does nothing. A field's id has to be its error's name.
 */
export function focusFirstProblem(errors: Record<string, string>): void {
    const field = [...document.querySelectorAll<HTMLElement>('form [id]')].find(
        (element) => element.id in errors,
    );

    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: 'center' });
}
