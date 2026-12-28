<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\IpUtils;
use Symfony\Component\HttpFoundation\Response;

/**
 * Laravel's TrustProxies runs first and reads what the web server in front passes on. Two things are left that a
 * live site cannot do without: who is asking when Cloudflare stands before that web server, and that the site is
 * on https.
 */
class ReadVisitorBehindProxies
{
    /** The addresses Cloudflare calls from, as published on https://www.cloudflare.com/ips (last changed 28 Sep 2023). */
    private const CLOUDFLARE = [
        '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '104.16.0.0/13', '104.24.0.0/14', '108.162.192.0/18',
        '131.0.72.0/22', '141.101.64.0/18', '162.158.0.0/15', '172.64.0.0/13', '173.245.48.0/20', '188.114.96.0/20',
        '190.93.240.0/20', '197.234.240.0/22', '198.41.128.0/17',
        '2400:cb00::/32', '2405:8100::/32', '2405:b500::/32', '2606:4700::/32', '2803:f800::/32', '2a06:98c0::/29', '2c0f:f248::/32',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $this->stayOnHttps($request);
        $this->nameTheVisitor($request);

        return $next($request);
    }

    /**
     * Cloudflare can call the web server over http while the visitor is on https. The header then says http, and every
     * link, script and style would be written with an address that the browser blocks. So the header never overrules
     * what the server or `APP_URL` says.
     */
    private function stayOnHttps(Request $request): void
    {
        $https = strtolower($request->server->getString('HTTPS'));
        $live = app()->isProduction() && str_starts_with((string) config('app.url'), 'https://');

        if ($live || ! in_array($https, ['', 'off'], true)) {
            $request->headers->remove('X-Forwarded-Proto');
            $request->server->set('HTTPS', 'on');
        }
    }

    /**
     * Without this every limit counts Cloudflare's own addresses, which many visitors share. The header is believed
     * only when Cloudflare is the one calling, because anyone else could write whatever they like in it.
     */
    private function nameTheVisitor(Request $request): void
    {
        $visitor = (string) $request->header('CF-Connecting-IP');

        if (filter_var($visitor, FILTER_VALIDATE_IP) === false || ! IpUtils::checkIp((string) $request->ip(), self::CLOUDFLARE)) {
            return;
        }

        if ($request->isFromTrustedProxy()) {
            $request->headers->set('X-Forwarded-For', $visitor);
        } else {
            $request->server->set('REMOTE_ADDR', $visitor);
        }
    }
}
