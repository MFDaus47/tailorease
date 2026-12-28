import { Form, Head } from '@inertiajs/react';
import InputError from '@/components/input-error';
import NewPasswordInput from '@/components/new-password-input';
import PasswordInput from '@/components/password-input';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { focusFirstProblem } from '@/lib/form-problem';
import { login } from '@/routes';
import { store } from '@/routes/register';

type Props = {
    passwordRules: string;
};

export default function Register({ passwordRules }: Props) {
    return (
        <>
            <Head title="Create an account" />
            <Form
                {...store.form()}
                resetOnSuccess={['password', 'password_confirmation']}
                onError={focusFirstProblem}
                className="flex flex-col gap-6"
            >
                {({ processing, errors }) => (
                    <>
                        <div className="grid gap-6">
                            <div className="grid gap-2">
                                <Label htmlFor="name">Name</Label>
                                <Input
                                    id="name"
                                    type="text"
                                    required
                                    autoFocus
                                    autoComplete="name"
                                    name="name"
                                    placeholder="Full name"
                                />
                                <InputError
                                    message={errors.name}
                                    className="mt-2"
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="email">Email address</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    required
                                    autoComplete="email"
                                    name="email"
                                    placeholder="email@example.com"
                                />
                                <InputError message={errors.email} />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="phone">Phone number</Label>
                                <Input
                                    id="phone"
                                    type="tel"
                                    required
                                    autoComplete="tel"
                                    name="phone"
                                    placeholder="012-345 6789"
                                />
                                <InputError message={errors.phone} />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="organisation">
                                    Organisation (optional)
                                </Label>
                                <Input
                                    id="organisation"
                                    type="text"
                                    autoComplete="organization"
                                    name="organisation"
                                    placeholder="Club, school or company"
                                />
                                <InputError message={errors.organisation} />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="password">Password</Label>
                                <NewPasswordInput
                                    id="password"
                                    required
                                    name="password"
                                    placeholder="Password"
                                    rules={passwordRules}
                                    error={errors.password}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="password_confirmation">
                                    Confirm password
                                </Label>
                                <PasswordInput
                                    id="password_confirmation"
                                    required
                                    autoComplete="new-password"
                                    name="password_confirmation"
                                    placeholder="Confirm password"
                                    passwordrules={passwordRules}
                                />
                                <InputError
                                    message={errors.password_confirmation}
                                />
                            </div>

                            <div className="grid gap-2">
                                <div className="flex items-start gap-3">
                                    <Checkbox
                                        id="consent"
                                        name="consent"
                                        value="1"
                                        required
                                    />
                                    <Label
                                        htmlFor="consent"
                                        className="leading-snug font-normal"
                                    >
                                        I have read the{' '}
                                        <a
                                            href="/privacy"
                                            target="_blank"
                                            className="underline"
                                        >
                                            privacy notice
                                        </a>{' '}
                                        and agree to my details being used to
                                        handle my orders.
                                    </Label>
                                </div>
                                <InputError message={errors.consent} />
                            </div>

                            <Button
                                type="submit"
                                className="mt-2 w-full"
                                disabled={processing}
                                data-test="register-user-button"
                            >
                                {processing && <Spinner />}
                                Create account
                            </Button>
                        </div>

                        <div className="text-center text-sm text-muted-foreground">
                            Already have an account?{' '}
                            <TextLink href={login()}>Log in</TextLink>
                        </div>
                    </>
                )}
            </Form>
        </>
    );
}

Register.layout = {
    title: 'Create an account',
    description: 'Enter your details below to create your account',
};
