import { Form, Head, router, usePoll } from '@inertiajs/react';
import { useEffect } from 'react';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { logout } from '@/routes';
import { edit as profile } from '@/routes/profile';
import { send } from '@/routes/verification';

type Props = {
    status?: string;
    email: string;
    /** The mail server would not take the last mail, and the queue is trying again. */
    delayed: boolean;
};

export default function VerifyEmail({ status, email, delayed }: Props) {
    // The link is often opened on another device or in the mail app. Once it is, the server answers with the next page.
    usePoll(15000);
    useEffect(() => {
        const look = () => {
            if (!document.hidden) {
                router.reload();
            }
        };

        document.addEventListener('visibilitychange', look);

        return () => document.removeEventListener('visibilitychange', look);
    }, []);

    return (
        <>
            <Head title="Email verification" />

            <div className="space-y-6">
                <p>
                    We sent a link to{' '}
                    <strong className="font-semibold break-words">
                        {email}
                    </strong>
                    . Tap it to start ordering. This page moves on by itself.
                </p>

                <p role="status" className="text-sm text-muted-foreground">
                    {delayed
                        ? 'The email is taking longer than usual, so we are trying again. It can take a few minutes.'
                        : status === 'verification-link-sent'
                          ? 'Sent again just now. Use the newest email.'
                          : 'Nothing after a minute? Look in your spam or junk folder.'}
                </p>

                <Form {...send.form()}>
                    {({ processing }) => (
                        <Button
                            type="submit"
                            disabled={processing}
                            className="w-full"
                        >
                            {processing && <Spinner />}
                            Send it again
                        </Button>
                    )}
                </Form>

                <div className="flex flex-wrap justify-between gap-x-6 gap-y-2 text-sm">
                    <TextLink href={profile()}>
                        Wrong address? Change it
                    </TextLink>
                    <TextLink href={logout()}>Log out</TextLink>
                </div>
            </div>
        </>
    );
}

VerifyEmail.layout = {
    title: 'Check your email',
    description: 'One tap in the email we just sent, and you are in.',
    back: null,
};
