<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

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
        // One limit for every sensitive endpoint (see config/eventify.php),
        // counted per IP AND per endpoint: someone hammering /login must
        // not lock the same IP out of /register or /forgot-password.
        RateLimiter::for('auth', fn (Request $request) => Limit::perMinute(
            config('eventify.auth_throttle_per_minute')
        )->by($request->ip() . '|' . $request->path()));
    }
}