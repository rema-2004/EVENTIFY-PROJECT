<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Requests\Organization\LoginOrganizationRequest;
use App\Http\Requests\Organization\RegisterOrganizationRequest;
use App\Http\Resources\OrganizationResource;
use App\Models\AuditLog;
use App\Models\Organization;
use App\Traits\ApiResponse;
use App\Traits\HandlesPasswordReset;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Http\JsonResponse;
use Laravel\Sanctum\PersonalAccessToken;

class OrgAuthController extends Controller
{
    use ApiResponse, HandlesPasswordReset;

    /**
     * POST /api/v1/org/register
     */
    public function register(RegisterOrganizationRequest $request): JsonResponse
    {
        $validated = $request->validated();

        // Registering again replaces a registration that never reached step 2,
        // or an organization rejected once (the request already checked this).
        $organization = Organization::where('email', $validated['email'])->first();

        if ($organization) {
            $this->resetForNewRegistration($organization);
        }

        $data = [
            'name' => $validated['name'],
            'slug' => $this->generateUniqueSlug($validated['name'], $organization?->id),
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'type' => $validated['type'] ?? null,
            'password' => Hash::make($validated['password']),
            // Organization CANNOT log in or publish events until an admin approves it.
            'status' => Organization::STATUS_PENDING,
        ];

        if ($organization) {
            $organization->forceFill($data)->save();
        } else {
            $organization = Organization::create($data);
        }

        $organization->refresh();

        AuditLog::record(
            type: AuditLog::TYPE_CREATE,
            action: 'Registered Organization',
            location: AuditLog::LOCATION_ORGANIZATIONS,
            actor: $organization,
            target: $organization,
            details: 'A new organization registered and is awaiting admin approval.',
        );

        // This token only works for the verification request (step 2).
        $token = $organization->createToken('eventify-org-verification', ['verification'])->plainTextToken;

        return $this->success([
            'organization' => new OrganizationResource($organization),
            'token' => $token,
        ], 'Step 1 done. Please send the verification request to finish.', 201);
    }

    /**
     * POST /api/v1/org/login
     */
    public function login(LoginOrganizationRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $organization = Organization::where('email', $validated['email'])->first();

        if (! $organization || ! Hash::check($validated['password'], $organization->password)) {
            // $organization is null when no account matches. The email the
            // person typed is deliberately NOT stored.
            AuditLog::record(
                type: AuditLog::TYPE_LOGIN,
                action: 'Login',
                location: AuditLog::LOCATION_DASHBOARD,
                actor: $organization,
                status: AuditLog::STATUS_FAILED,
                details: 'Login attempt failed due to invalid credentials.',
            );

            return $this->error('Invalid credentials', 401);
        }

        if ($organization->status === Organization::STATUS_SUSPENDED) {
            AuditLog::record(
                type: AuditLog::TYPE_LOGIN,
                action: 'Login',
                location: AuditLog::LOCATION_DASHBOARD,
                actor: $organization,
                status: AuditLog::STATUS_FAILED,
                details: 'Login was blocked because the organization is suspended.',
            );

            return $this->error('Your organization account has been suspended. Please contact support.', 403);
        }

        if ($organization->isUnsubmitted()) {
            AuditLog::record(
                type: AuditLog::TYPE_LOGIN,
                action: 'Login',
                location: AuditLog::LOCATION_DASHBOARD,
                actor: $organization,
                status: AuditLog::STATUS_FAILED,
                details: 'Login was blocked because the registration was never completed.',
            );

            return $this->error('Your registration is not complete. Please register again and send the verification request.', 403);
        }

        if ($organization->status === Organization::STATUS_PENDING) {
            AuditLog::record(
                type: AuditLog::TYPE_LOGIN,
                action: 'Login',
                location: AuditLog::LOCATION_DASHBOARD,
                actor: $organization,
                status: AuditLog::STATUS_FAILED,
                details: 'Login was blocked because the organization is still under review.',
            );

            return $this->error('Your organization is under review. We will email you once a decision is made.', 403);
        }

        if ($organization->status === Organization::STATUS_REJECTED) {
            AuditLog::record(
                type: AuditLog::TYPE_LOGIN,
                action: 'Login',
                location: AuditLog::LOCATION_DASHBOARD,
                actor: $organization,
                status: AuditLog::STATUS_FAILED,
                details: 'Login was blocked because the organization application was rejected.',
            );

            $message = 'Your organization application was rejected.';

            if ($organization->admin_notes) {
                $message .= ' Reason: ' . $organization->admin_notes;
            }

            $message .= $organization->canReapply()
                ? ' You can register again with the same email.'
                : ' This email can no longer be used to register.';

            return $this->error($message, 403);
        }

        $token = $organization->createToken('eventify-org-token')->plainTextToken;

        AuditLog::record(
            type: AuditLog::TYPE_LOGIN,
            action: 'Login',
            location: AuditLog::LOCATION_DASHBOARD,
            actor: $organization,
            details: 'Organization successfully logged into the platform.',
        );

        return $this->success([
            'organization' => new OrganizationResource($organization),
            'token' => $token,
        ], 'Logged in successfully');
    }

    /**
     * POST /api/v1/org/logout
     * Requires auth:organization guard.
     */
    public function logout(): JsonResponse
    {
        /** @var \App\Models\Organization $organization */
        $organization = Auth::guard('organization')->user();

        $token = $organization->currentAccessToken();

        // TransientToken (session-based) has no delete() — only real API tokens do.
        if ($token instanceof PersonalAccessToken) {
            $token->delete();
        }

        AuditLog::record(
            type: AuditLog::TYPE_LOGOUT,
            action: 'Logout',
            location: AuditLog::LOCATION_DASHBOARD,
            actor: $organization,
            details: 'Organization session was ended.',
        );

        return $this->success(null, 'Logged out successfully');
    }

    /**
     * GET /api/v1/org/me
     * Requires auth:organization guard.
     */
    public function me(): JsonResponse
    {
        return $this->success(
            new OrganizationResource(Auth::guard('organization')->user())
        );
    }

    /**
     * POST /api/v1/org/forgot-password
     */
    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        $email = $request->validated('email');
        $organization = Organization::where('email', $email)->first();

        if ($organization) {
            $this->createAndDeliverResetToken(
                'organization_password_reset_tokens',
                $email,
                config('app.frontend_org_reset_url')
            );
        }

        return $this->success(
            null,
            'If an organization account with that email exists, a password reset link has been sent.'
        );
    }

    /**
     * POST /api/v1/org/reset-password
     */
    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $valid = $this->isResetTokenValid(
            'organization_password_reset_tokens',
            $validated['email'],
            $validated['token']
        );

        if (! $valid) {
            return $this->error('This password reset link is invalid or has expired.', 400);
        }

        $organization = Organization::where('email', $validated['email'])->first();

        if (! $organization) {
            return $this->error('This password reset link is invalid or has expired.', 400);
        }

        $organization->update(['password' => Hash::make($validated['password'])]);

        $this->deleteResetToken('organization_password_reset_tokens', $validated['email']);

        $organization->tokens()->delete();

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: 'Reset Password',
            location: AuditLog::LOCATION_SECURITY,
            actor: $organization,
            sensitive: true,
            details: 'Password was reset using a reset link.',
        );

        return $this->success(null, 'Password has been reset successfully. Please log in again.');
    }

    /**
     * Generates a unique URL-friendly slug from the organization name.
     * Appends a random suffix if the base slug is already taken.
     */
    private function generateUniqueSlug(string $name, ?int $ignoreId = null): string
    {
        $baseSlug = Str::slug($name);
        $slug = $baseSlug;
        $counter = 1;

        while (Organization::withTrashed()->where('slug', $slug)->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))->exists()) {
            $slug = $baseSlug . '-' . $counter;
            $counter++;
        }

        return $slug;
    }

    /**
     * Wipes what an earlier attempt left behind: files, documents, tokens and
     * verification data. The rejection counter is kept on purpose.
     */
    private function resetForNewRegistration(Organization $organization): void
    {
        foreach ($organization->documents as $document) {
            Storage::disk('local')->delete($document->path);
        }

        if ($organization->license_document) {
            Storage::disk('local')->delete($organization->license_document);
        }

        $organization->documents()->delete();
        $organization->tokens()->delete();

        $organization->forceFill([
            'license_document' => null,
            'representative_name' => null,
            'representative_title' => null,
            'representative_phone' => null,
            'verification_submitted_at' => null,
            'authority_confirmed_at' => null,
            'accuracy_confirmed_at' => null,
            'admin_notes' => null,
            'verified_at' => null,
            'description' => null,
            'website' => null,
            'city' => null,
            'country' => null,
        ]);
    }
}