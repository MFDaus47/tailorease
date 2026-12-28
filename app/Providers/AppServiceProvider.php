<?php

namespace App\Providers;

use App\Models\Passkey;
use App\Models\User;
use App\Support\AuthMail;
use Carbon\CarbonImmutable;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;
use Laravel\Passkeys\Passkeys;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Passkeys::usePasskeyModel(Passkey::class);

        $this->configureDefaults();
        $this->configurePasskeyOrigins();
        $this->configureProxies();
        $this->configureRateLimits();
        $this->configureMail();
    }

    /**
     * The web server in front (Caddy on the same machine, seen through Docker) ends the HTTPS connection and passes on
     * who is asking. Only private addresses are believed, so a visitor cannot make up their own. A server that names
     * its own in config/trustedproxy.php keeps them.
     */
    protected function configureProxies(): void
    {
        config(['trustedproxy.proxies' => config('trustedproxy.proxies') ?? [
            '127.0.0.0/8', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '::1', 'fc00::/7',
        ]]);
    }

    /**
     * The verification and password reset mails say who they are from, not "Laravel".
     */
    protected function configureMail(): void
    {
        VerifyEmail::toMailUsing(fn (User $user, string $url) => AuthMail::verify($user, $url));
        ResetPassword::toMailUsing(fn (User $user, string $token) => AuthMail::reset($user, $token));
    }

    /**
     * Drawing a vector file is the most expensive thing a customer can ask for, so each
     * person gets six preview requests a minute.
     */
    protected function configureRateLimits(): void
    {
        $who = fn (Request $request): string => (string) ($request->user()?->id ?: $request->ip());

        RateLimiter::for('rasterize', fn (Request $request) => Limit::perMinute(6)->by($who($request)));
        RateLimiter::for('orders', fn (Request $request) => Limit::perMinute(10)->by($who($request)));
        RateLimiter::for('messages', fn (Request $request) => Limit::perMinute(30)->by($who($request)));
        RateLimiter::for('designs', fn (Request $request) => Limit::perMinute(20)->by($who($request)));
        RateLimiter::for('payments', fn (Request $request) => Limit::perMinute(5)->by($who($request)));
        // Counted on its own: someone who just paid must not be turned away because they needed a few tries.
        RateLimiter::for('payment-returns', fn (Request $request) => Limit::perMinute(30)->by($who($request)));
        // Fortify has no limiter of its own on sign-up. Every Fortify route runs this one, so it only counts registrations.
        // A whole campus can share one address, so this leaves room for many people signing up at the same time.
        RateLimiter::for('register', fn (Request $request) => $request->routeIs('register.store') ? Limit::perMinute(30)->by((string) $request->ip()) : Limit::none());
    }

    /**
     * A passkey is refused when the browser's address is not on the list of allowed origins. The list comes from
     * APP_URL, so one written with http would lock out every passkey on a site that visitors open with https. The
     * https form of each address is therefore always allowed as well.
     */
    protected function configurePasskeyOrigins(): void
    {
        Passkeys::allowedOriginsUsing(function (): array {
            $origins = Config::array('passkeys.allowed_origins');

            return array_values(array_unique([...$origins, ...preg_replace('#^http://#i', 'https://', $origins)]));
        });
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }
}
