/**
 * What to tell someone whose request never reached the app, or null when the app answered and its own page
 * says it better. Status null means that there was no answer at all.
 */
export function problemMessage(status: number | null): string | null {
    if (status === null) {
        return 'No connection. Check your internet, then try again.';
    }

    if (status === 413) {
        return 'That is too big to send. Use a smaller file, then try again.';
    }

    // The server is restarting, or it is too busy to answer.
    if (status >= 502 && status <= 504) {
        return 'The site is not answering. Try again in a minute.';
    }

    return null;
}
