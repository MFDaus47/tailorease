/**
 * Times from the server are UTC. The shop and its customers are in Malaysia, so every
 * date and time on screen is shown in Asia/Kuala_Lumpur (UTC+8, no daylight saving).
 */

const TIME_ZONE = 'Asia/Kuala_Lumpur';

const dateTime = new Intl.DateTimeFormat('en-MY', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
});

const dateOnly = new Intl.DateTimeFormat('en-MY', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
});

function parse(value: string | null | undefined): Date | null {
    if (!value) {
        return null;
    }

    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
}

/** "5 Dec 2026, 12:30 am" in Malaysia time. Empty when there is no valid time. */
export function formatMyt(value: string | null | undefined): string {
    const date = parse(value);

    return date
        ? dateTime
              .format(date)
              .replace(/\bAM\b/, 'am')
              .replace(/\bPM\b/, 'pm')
        : '';
}

/** "5 Dec 2026" in Malaysia time. */
export function formatMytDate(value: string | null | undefined): string {
    const date = parse(value);

    return date ? dateOnly.format(date) : '';
}
