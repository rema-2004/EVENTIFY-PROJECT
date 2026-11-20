<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

/**
 * The token handed out at registration only works for the verification
 * request (ability "verification"). Every other organization route needs a
 * normal login token.
 */
class EnsureFullOrganizationToken
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->user('organization')?->currentAccessToken();

        if ($token instanceof PersonalAccessToken && ! $token->can('*')) {
            return response()->json([
                'success' => false,
                'message' => 'Your organization is not verified yet.',
            ], 403);
        }

        return $next($request);
    }
}