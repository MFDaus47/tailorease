<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * Headers that limit what a page can do if something goes wrong: no framing, no sniffing,
 * a content policy with a per-request nonce for scripts, and HSTS in production.
 */
class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $nonce = base64_encode(Str::random(16));
        Vite::useCspNonce($nonce);

        $response = $next($request);

        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');

        $name = config('security.csp_enforce') ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only';
        $response->headers->set($name, $this->policy($nonce));

        if (app()->isProduction() && $request->isSecure()) {
            $response->headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }

        return $response;
    }

    private function policy(string $nonce): string
    {
        $dev = app()->isProduction() ? [] : (array) config('security.vite_dev_origins');
        $devSockets = array_map(fn (string $origin) => str_replace('http', 'ws', $origin), $dev);

        $directives = [
            "default-src 'self'",
            "script-src 'self' 'nonce-{$nonce}' 'wasm-unsafe-eval' ".implode(' ', $dev),
            "style-src 'self' 'unsafe-inline' https://fonts.bunny.net ".implode(' ', $dev),
            "font-src 'self' data: https://fonts.bunny.net ".implode(' ', $dev),
            "img-src 'self' data: blob:",
            "connect-src 'self' blob: data: ".implode(' ', [...$dev, ...$devSockets]),
            "worker-src 'self' blob:",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
        ];

        return implode('; ', array_map('trim', $directives));
    }
}
