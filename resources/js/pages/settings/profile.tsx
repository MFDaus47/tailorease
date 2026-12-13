import { Form, Head, usePage } from '@inertiajs/react';
import { Link } from '@inertiajs/react';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import DeleteUser from '@/components/delete-user';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { edit } from '@/routes/profile';
import { send } from '@/routes/verification';
import type { Auth } from '@/types';

type PageProps = {
    auth: Auth;
};

export default function Profile({
    mustVerifyEmail,
    status,
}: {
    mustVerifyEmail: boolean;
    status?: string;
}) {
    const { auth } = usePage<PageProps>().props;

    return (
        <>
            <Head title="Profile settings" />

            <h1 className="sr-only">Profile settings</h1>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title="Profile"
                    description="Update your name and email address"
                />

                <Form
                    {...ProfileController.update.form()}
                    options={{
                        preserveScroll: true,
                    }}
                    className="space-y-6"
                >
                    {({ processing, errors }) => (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="name">Name</Label>

                                <Input
                                    id="name"
                                    className="mt-1 block w-full"
                                    defaultValue={auth.user.name}
                                    name="name"
                                    required
                                    autoComplete="name"
                                    placeholder="Full name"
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.name}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="email">Email address</Label>

                                <Input
                                    id="email"
                                    type="email"
                                    className="mt-1 block w-full"
                                    defaultValue={auth.user.email}
                                    name="email"
                                    required
                                    autoComplete="username"
                                    placeholder="Email address"
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.email}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="phone">Phone number</Label>
                                <Input
                                    id="phone"
                                    type="tel"
                                    required
                                    autoComplete="tel"
                                    name="phone"
                                    defaultValue={String(auth.user.phone ?? '')}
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
                                    defaultValue={String(
                                        auth.user.organisation ?? '',
                                    )}
                                    placeholder="Club, school or company"
                                />
                                <InputError message={errors.organisation} />
                            </div>

                            <div className="flex items-start gap-3">
                                {/* An unchecked box sends nothing, so the hidden 0 is what turns it off. */}
                                <input
                                    type="hidden"
                                    name="email_notifications"
                                    value="0"
                                />
                                <input
                                    id="email_notifications"
                                    type="checkbox"
                                    name="email_notifications"
                                    value="1"
                                    defaultChecked={
                                        auth.user.email_notifications !== false
                                    }
                                    className="mt-1 h-4 w-4 accent-primary"
                                />
                                <div>
                                    <Label htmlFor="email_notifications">
                                        Email me about my orders
                                    </Label>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        Order updates, payments and messages.
                                        Turn it off and you still see everything
                                        in the app.
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-start gap-3">
                                <input
                                    type="hidden"
                                    name="whatsapp_notifications"
                                    value="0"
                                />
                                <input
                                    id="whatsapp_notifications"
                                    type="checkbox"
                                    name="whatsapp_notifications"
                                    value="1"
                                    defaultChecked={
                                        auth.user.whatsapp_notifications ===
                                        true
                                    }
                                    className="mt-1 h-4 w-4 accent-primary"
                                />
                                <div>
                                    <Label htmlFor="whatsapp_notifications">
                                        Message me on WhatsApp about my orders
                                    </Label>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        Replies from the shop arrive on WhatsApp
                                        too, and you can answer there. If you do
                                        not answer, we email you.
                                    </p>
                                </div>
                            </div>

                            {mustVerifyEmail &&
                                auth.user.email_verified_at === null && (
                                    <div>
                                        <p className="-mt-4 text-sm text-muted-foreground">
                                            Your email address is unverified.{' '}
                                            <Link
                                                href={send()}
                                                as="button"
                                                className="text-foreground underline decoration-neutral-300 underline-offset-4 transition-colors duration-300 ease-out hover:decoration-current! dark:decoration-neutral-500"
                                            >
                                                Click here to re-send the
                                                verification email.
                                            </Link>
                                        </p>

                                        {status ===
                                            'verification-link-sent' && (
                                            <div className="mt-2 text-sm font-medium text-green-600">
                                                A new verification link has been
                                                sent to your email address.
                                            </div>
                                        )}
                                    </div>
                                )}

                            <div className="flex items-center gap-4">
                                <Button
                                    disabled={processing}
                                    data-test="update-profile-button"
                                >
                                    Save
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </div>

            <div className="space-y-4">
                <Heading
                    variant="small"
                    title="Your data"
                    description="Download everything the shop holds about you: your account, orders, payments and messages."
                />
                <Button variant="outline" asChild>
                    <a href="/settings/data">Download my data</a>
                </Button>
            </div>

            <DeleteUser />
        </>
    );
}

Profile.layout = {
    breadcrumbs: [
        {
            title: 'Profile settings',
            href: edit(),
        },
    ],
};
