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
        $this->configureRateLimits();
        $this->configureMail();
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
        RateLimiter::for('rasterize', fn (Request $request) => Limit::perMinute(6)->by((string) ($request->user()?->id ?: $request->ip())));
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
