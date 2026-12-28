<?php

use App\Http\Middleware\EnsureAccountIsActive;
use App\Http\Middleware\EnsureUserIsTailor;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\SecurityHeaders;
use App\Support\ErrorPage;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;
use Symfony\Component\HttpKernel\Exception\HttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'tailor' => EnsureUserIsTailor::class,
        ]);

        $middleware->validateCsrfTokens(except: ['chip/callback', 'whatsapp/webhook']);

        // A web server in front (Caddy on the same machine, seen through Docker) ends the HTTPS connection and passes on
        // who is asking. Only private addresses are believed, so a visitor cannot make up their own.
        $middleware->trustProxies(
            at: ['127.0.0.0/8', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '::1', 'fc00::/7'],
            headers: Request::HEADER_X_FORWARDED_FOR | Request::HEADER_X_FORWARDED_HOST | Request::HEADER_X_FORWARDED_PROTO,
        );

        $middleware->encryptCookies(except: ['appearance', 'sidebar_state']);

        $middleware->web(append: [
            SecurityHeaders::class,
            EnsureAccountIsActive::class,
            HandleAppearance::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            // The vector preview asks for ndjson so it can show progress, and still needs a readable JSON error.
            fn (Request $request) => $request->is('api/*') || $request->expectsJson() || str_contains((string) $request->header('Accept'), 'ndjson'),
        );

        $exceptions->render(fn (HttpException $e, Request $request) => ErrorPage::oldVerificationLink($e, $request));
        $exceptions->render(fn (HttpException $e, Request $request) => ErrorPage::refusal($e, $request));
        $exceptions->respond(fn (SymfonyResponse $response, Throwable $e, Request $request) => ErrorPage::for($response, $request) ?? $response);
    })->create();
