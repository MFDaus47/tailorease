import type { ComponentProps } from 'react';
import { useId, useState } from 'react';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import { passwordHint } from '@/lib/password-rules';

type Props = Omit<ComponentProps<typeof PasswordInput>, 'passwordrules'> & {
    rules: string;
    error?: string;
};

/** For choosing a password: says what it needs before the form is sent, and what is still missing while typing. */
export default function NewPasswordInput({ rules, error, ...props }: Props) {
    const [typed, setTyped] = useState('');
    const hint = useId();

    return (
        <>
            <PasswordInput
                autoComplete="new-password"
                {...props}
                passwordrules={rules}
                aria-describedby={hint}
                aria-invalid={error ? true : undefined}
                onInput={(e) => setTyped(e.currentTarget.value)}
            />
            <div id={hint} className="grid gap-1">
                <p className="text-sm text-muted-foreground">
                    {passwordHint(rules, typed)}
                </p>
                <InputError message={error} />
            </div>
        </>
    );
}
