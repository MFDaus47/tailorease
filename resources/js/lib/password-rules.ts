/** What a password still needs, worded for the person choosing it. The rules arrive in the `passwordrules` format browsers read. */
type Need = { words: string; met: (password: string) => boolean };

const REQUIRED: Record<string, Need> = {
    lower: { words: 'a small letter', met: (p) => /\p{Ll}/u.test(p) },
    upper: { words: 'a capital letter', met: (p) => /\p{Lu}/u.test(p) },
    digit: { words: 'a number', met: (p) => /\p{N}/u.test(p) },
    // The server counts a space as a symbol too.
    special: {
        words: 'a symbol such as ! or @',
        met: (p) => /[\p{Z}\p{S}\p{P}]/u.test(p),
    },
};

function needs(rules: string): Need[] {
    return rules.split(';').flatMap((rule) => {
        const [name, value] = rule.split(':').map((part) => part.trim());

        if (name === 'minlength') {
            const least = Number(value);

            return [
                {
                    words: `at least ${least} characters`,
                    met: (p: string) => [...p].length >= least,
                },
            ];
        }

        return name === 'required' && REQUIRED[value] ? [REQUIRED[value]] : [];
    });
}

function list(words: string[]): string {
    return words.length < 2
        ? words.join('')
        : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

/** "Use at least 12 characters, a capital letter and a number." While typing, only what is still missing. */
export function passwordHint(rules: string, password = ''): string {
    const missing = needs(rules).filter((need) => !need.met(password));

    if (!missing.length) {
        return needs(rules).length
            ? 'This password is long and varied enough.'
            : '';
    }

    return `${password ? 'Still needs' : 'Use'} ${list(missing.map((need) => need.words))}.`;
}
