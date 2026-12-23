<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\GoogleLoginRequest;
use App\Http\Requests\Auth\UserForgotPasswordRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Resources\UserResource;
use App\Models\AuditLog;
use App\Models\User;
use App\Traits\ApiResponse;
use App\Traits\HandlesPasswordReset;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Http\JsonResponse;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    use ApiResponse, HandlesPasswordReset;

    /**
     * POST /api/v1/register
     */
    public function register(RegisterRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'password' => Hash::make($validated['password']),
            'role' => User::ROLE_USER,
            'status' => User::STATUS_ACTIVE,
        ]);

        $user->refresh();

        AuditLog::record(
            type: AuditLog::TYPE_CREATE,
            action: 'Registered Account',
            location: AuditLog::LOCATION_USERS,
            actor: $user,
            target: $user,
            details: 'A new student account was registered.',
        );

        $token = $user->createToken('eventify-token')->plainTextToken;

        return $this->success([
            'user' => new UserResource($user->loadProfile()),
            'token' => $token,
        ], 'Registered successfully', 201);
    }

    /**
     * POST /api/v1/login
     */
    public function login(LoginRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $user = User::findByLogin($request->identifier());

        if (! $user || ! Hash::check($validated['password'], $user->password)) {
            AuditLog::record(
                type: AuditLog::TYPE_LOGIN,
                action: 'Login',
                location: AuditLog::LOCATION_DASHBOARD,
                actor: $user,
                status: AuditLog::STATUS_FAILED,
                details: 'Login attempt failed due to invalid credentials.',
            );

            return $this->error('Invalid credentials', 401);
        }

        if (! $user->isActive()) {
            AuditLog::record(
                type: AuditLog::TYPE_LOGIN,
                action: 'Login',
                location: AuditLog::LOCATION_DASHBOARD,
                actor: $user,
                status: AuditLog::STATUS_FAILED,
                details: 'Login was blocked because the account is ' . $user->status . '.',
            );

            return $this->error(
                'Your account is ' . $user->status . '. Please contact support.',
                403
            );
        }

        $deletionCancelled = $user->deletion_scheduled_at !== null;

        if ($deletionCancelled) {
            $user->forceFill(['deletion_scheduled_at' => null])->save();

            AuditLog::record(
                type: AuditLog::TYPE_UPDATE,
                action: 'Cancelled Account Deletion',
                location: AuditLog::LOCATION_SETTINGS,
                actor: $user,
                target: $user,
                sensitive: true,
                details: 'Participant logged in and cancelled the scheduled account deletion.',
            );
        }

        $token = $user->createToken('eventify-token')->plainTextToken;

        AuditLog::record(
            type: AuditLog::TYPE_LOGIN,
            action: 'Login',
            location: AuditLog::LOCATION_DASHBOARD,
            actor: $user,
            details: 'User successfully logged into the platform.',
        );

        return $this->success([
            'user' => new UserResource($user->loadProfile()),
            'token' => $token,
            'deletion_cancelled' => $deletionCancelled,
        ], 'Logged in successfully');
    }

    /**
     * POST /api/v1/auth/google
     *
     * Sign in with Google. The frontend (using @react-oauth/google or
     * Google Identity Services) sends the ID token ("credential") here,
     * and we verify it with Google's tokeninfo endpoint.
     *
     * Rules:
     * - The token must be issued for our Client ID (aud check).
     * - The Google email must be verified.
     * - First sign-in: find by google_id; if not found, try email.
     *   * email exists  -> link Google to that account (provider=google).
     *   * email free    -> create a new student account.
     * - Suspended / banned accounts: refused with 403 (same as /login).
     * - A scheduled deletion (14 days) is cancelled (same as /login).
     */
    public function google(GoogleLoginRequest $request): JsonResponse
    {
        $credential = $request->validated('credential');
        /** @var \Illuminate\Http\Client\Response $response */
        $response = Http::timeout(10)->get(
            'https://oauth2.googleapis.com/tokeninfo',
            ['id_token' => $credential]
        );

        if (! $response->successful()) {
            return $this->error('Invalid Google credential.', 401);
        }

        $data = $response->json();

        $clientId = config('services.google.client_id');

        if (! $clientId || ($data['aud'] ?? null) !== $clientId) {
            return $this->error(
                'This Google account is not authorized for this application.',
                401
            );
        }

        if (! filter_var($data['email_verified'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
            return $this->error('Your Google email is not verified.', 403);
        }

        $googleId = $data['sub'] ?? null;
        $email = $data['email'] ?? null;
        $name = $data['name'] ?? null;

        if (! $googleId || ! $email) {
            return $this->error('Incomplete Google profile.', 401);
        }

        $user = User::where('google_id', $googleId)->first();
        $created = false;
        $linked = false;

        if (! $user) {
            $existing = User::withTrashed()->where('email', $email)->first();

            if ($existing && $existing->trashed()) {
                return $this->error('This email is linked to a deactivated account.', 403);
            }

            if ($existing && $existing->google_id && $existing->google_id !== $googleId) {
                return $this->error('This email is already linked to another Google account.', 409);
            }

            if ($existing) {
                $existing->forceFill([
                    'google_id' => $googleId,
                    'provider' => User::PROVIDER_GOOGLE,
                ])->save();

                $user = $existing;
                $linked = true;
            } else {
                $user = User::create([
                    'name' => $name ?: $email,
                    'email' => $email,
                    'password' => null,
                    'role' => User::ROLE_USER,
                    'status' => User::STATUS_ACTIVE,
                    'google_id' => $googleId,
                    'provider' => User::PROVIDER_GOOGLE,
                ]);
                $user->refresh();
                $created = true;
            }
        }

        if (! $user->isActive()) {
            AuditLog::record(
                type: AuditLog::TYPE_LOGIN,
                action: 'Login',
                location: AuditLog::LOCATION_DASHBOARD,
                actor: $user,
                status: AuditLog::STATUS_FAILED,
                details: 'Google login was blocked because the account is ' . $user->status . '.',
            );

            return $this->error(
                'Your account is ' . $user->status . '. Please contact support.',
                403
            );
        }

        $deletionCancelled = $user->deletion_scheduled_at !== null;

        if ($deletionCancelled) {
            $user->forceFill(['deletion_scheduled_at' => null])->save();

            AuditLog::record(
                type: AuditLog::TYPE_UPDATE,
                action: 'Cancelled Account Deletion',
                location: AuditLog::LOCATION_SETTINGS,
                actor: $user,
                target: $user,
                sensitive: true,
                details: 'Participant logged in with Google and cancelled the scheduled account deletion.',
            );
        }

        if ($created) {
            AuditLog::record(
                type: AuditLog::TYPE_CREATE,
                action: 'Registered Account',
                location: AuditLog::LOCATION_USERS,
                actor: $user,
                target: $user,
                details: 'A new student account was registered through Google.',
            );
        } elseif ($linked) {
            AuditLog::record(
                type: AuditLog::TYPE_UPDATE,
                action: 'Linked Google Account',
                location: AuditLog::LOCATION_SECURITY,
                actor: $user,
                target: $user,
                sensitive: true,
                details: 'Google sign-in was linked to an existing account.',
            );
        }

        $token = $user->createToken('eventify-token')->plainTextToken;

        if (! $created) {
            AuditLog::record(
                type: AuditLog::TYPE_LOGIN,
                action: 'Login',
                location: AuditLog::LOCATION_DASHBOARD,
                actor: $user,
                details: 'User successfully logged into the platform via Google.',
            );
        }

        return $this->success([
            'user' => new UserResource($user->loadProfile()),
            'token' => $token,
            'deletion_cancelled' => $deletionCancelled,
        ], 'Logged in successfully');
    }

    /**
     * POST /api/v1/logout
     */
    public function logout(): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        $token = $user->currentAccessToken();

        if ($token instanceof PersonalAccessToken) {
            $token->delete();
        }

        AuditLog::record(
            type: AuditLog::TYPE_LOGOUT,
            action: 'Logout',
            location: AuditLog::LOCATION_DASHBOARD,
            actor: $user,
            details: 'User session was ended.',
        );

        return $this->success(null, 'Logged out successfully');
    }

    /**
     * POST /api/v1/forgot-password
     */
    public function forgotPassword(UserForgotPasswordRequest $request): JsonResponse
    {
        $user = User::findByLogin($request->identifier());

        if ($user) {
            $this->createAndDeliverResetToken(
                'password_reset_tokens',
                $user->email,
                config('app.frontend_reset_url')
            );
        }

        return $this->success(
            null,
            'If an account with that email or phone exists, a password reset link has been sent.'
        );
    }

    /**
     * POST /api/v1/reset-password
     */
    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $valid = $this->isResetTokenValid(
            'password_reset_tokens',
            $validated['email'],
            $validated['token']
        );

        if (! $valid) {
            return $this->error('This password reset link is invalid or has expired.', 400);
        }

        $user = User::where('email', $validated['email'])->first();
        $user->update(['password' => Hash::make($validated['password'])]);

        $this->deleteResetToken('password_reset_tokens', $validated['email']);

        $user->tokens()->delete();

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: 'Reset Password',
            location: AuditLog::LOCATION_SECURITY,
            actor: $user,
            sensitive: true,
            details: 'Password was reset using a reset link.',
        );

        return $this->success(null, 'Password has been reset successfully. Please log in again.');
    }

    /**
     * GET /api/v1/me
     */
    public function me(): JsonResponse
    {
        $user = Auth::user();

        return $this->success(new UserResource($user instanceof User ? $user->loadProfile() : $user));
    }
}