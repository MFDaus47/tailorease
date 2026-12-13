<?php

namespace App\Support;

use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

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
