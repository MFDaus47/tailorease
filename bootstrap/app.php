<?php

use App\Http\Middleware\EnsureAccountIsActive;
use App\Http\Middleware\EnsureUserIsTailor;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\ReadVisitorBehindProxies;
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

        // Which web servers are believed is in AppServiceProvider. These are the headers that Caddy writes itself.
        $middleware->trustProxies(headers: Request::HEADER_X_FORWARDED_FOR | Request::HEADER_X_FORWARDED_HOST | Request::HEADER_X_FORWARDED_PROTO);
        $middleware->append(ReadVisitorBehindProxies::class);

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
