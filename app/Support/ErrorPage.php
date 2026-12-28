<?php

namespace App\Support;

use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Failures a person can meet, shown as a page of the app with a plain sentence. The text is
 * fixed here on purpose: an exception's own message can carry a path or a query.
 */
class ErrorPage
{
    public const PAGES = [
        403 => ['You can\'t open this', 'Your account doesn\'t have access to this page.'],
        404 => ['Page not found', 'That page doesn\'t exist, or it isn\'t yours to see.'],
        419 => ['Session expired', 'You were away for a while. Reload the page and try again; you may need to sign in first.'],
        429 => ['Too many requests', 'You\'re going a little fast. Wait a minute and try again.'],
        500 => ['Something went wrong', 'It was our fault, not yours. Try again in a moment; if it keeps happening, tell the shop.'],
        503 => ['Back soon', 'Tailor-Ease is being updated. Please try again in a few minutes.'],
    ];

    /**
     * What to do when a button press or a form in the app is turned down: the step came too late (the second of two
     * taps, or another tailor was faster), too often, or after the session ran out. An error page would throw away
     * what the person typed, so they go back to their page, which reloads with the latest facts, and read why in a
     * toast. The error bag makes the form treat it as a failure. Null leaves everything else to the usual handling.
     */
    public static function refusal(HttpException $e, Request $request): ?RedirectResponse
    {
        if (! $request->header('X-Inertia') || $request->isMethodSafe()) {
            return null;
        }

        $message = match ($e->getStatusCode()) {
            409, 422 => $e->getMessage() ?: 'That did not work. Please try again.',
            419 => 'You were away for a while, so nothing was sent. Please try again.',
            429 => self::PAGES[429][1],
            default => null,
        };

        if ($message === null) {
            return null;
        }

        Inertia::flash('toast', ['type' => 'error', 'message' => $message]);

        return back()->withErrors(['refused' => $message]);
    }

    /**
     * A verification link lives for an hour, and only for the address it was made for. "You can't open this" would leave
     * a new customer stuck after that, so they go back to the page that sends a new one.
     */
    public static function oldVerificationLink(HttpException $e, Request $request): ?RedirectResponse
    {
        if ($e->getStatusCode() !== 403 || ! $request->routeIs('verification.verify')) {
            return null;
        }

        Inertia::flash('toast', $request->user()?->hasVerifiedEmail()
            ? ['type' => 'success', 'message' => 'Your email address is already confirmed.']
            : ['type' => 'error', 'message' => 'That link no longer works. Press "Send it again" for a new one.']);

        return redirect()->route('verification.notice');
    }

    /**
     * The error page for this response, or null to leave it alone: a request that wants JSON,
     * a status with no page here, or a server error while debugging, which keeps the debug page.
     */
    public static function for(Response $response, Request $request): ?Response
    {
        $status = $response->getStatusCode();

        if (! isset(self::PAGES[$status])
            || $request->expectsJson()
            || $request->is('api/*')
            || str_contains((string) $request->header('Accept'), 'ndjson')
            || ($status >= 500 && config('app.debug'))) {
            return null;
        }

        [$title, $message] = self::PAGES[$status];

        return Inertia::render('error', ['status' => $status, 'title' => $title, 'message' => $message])
            ->toResponse($request)
            ->setStatusCode($status);
    }
}
