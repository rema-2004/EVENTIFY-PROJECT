<?php

namespace App\Http\Controllers\Api\V1\Organization;

use App\Http\Controllers\Controller;
use App\Http\Requests\Organization\ChangePasswordRequest;
use App\Http\Requests\Organization\UpdateProfileRequest;
use App\Http\Resources\OrganizationResource;
use App\Mail\EmailChangeConfirmMail;
use App\Mail\EmailChangeNoticeMail;
use App\Models\AuditLog;
use App\Models\Organization;
use App\Traits\ApiResponse;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;

class ProfileController extends Controller
{
    use ApiResponse;

    private const EMAIL_CONFIRM_MINUTES = 60;

    /**
     * PATCH /api/v1/org/profile
     * Partial update — only the fields sent are changed. Viewing the
     * profile is the existing GET /api/v1/org/me.
     *
     * The slug is never touched, even when the name changes, so links
     * that already use it keep working.
     */
    public function update(UpdateProfileRequest $request): JsonResponse
    {
        /** @var Organization $organization */
        $organization = Auth::guard('organization')->user();

        // current_password was only needed for validation.
        $data = collect($request->validated())->except('current_password')->all();

        // A different email is never saved straight away: it waits for
        // the owner of the new address to open the link we mail to it.
        $newEmail = $data['email'] ?? null;
        unset($data['email']);
        $emailRequested = $newEmail !== null && $newEmail !== $organization->email;

        $organization->fill($data);

        $changedFields = array_keys($organization->getDirty());

        if ($changedFields !== []) {
            $organization->save();

            // An email change is logged separately (and as sensitive) by
            // requestEmailChange(), so this log only covers the other fields.
            AuditLog::record(
                type: AuditLog::TYPE_UPDATE,
                action: 'Updated Organization Profile',
                location: AuditLog::LOCATION_SETTINGS,
                actor: $organization,
                target: $organization,
                details: 'Organization updated its profile.',
                // Only the names of the changed fields, never their values.
                metadata: ['fields' => $changedFields],
            );
        }

        if ($emailRequested) {
            $this->requestEmailChange($organization, $newEmail);
        } elseif (array_key_exists('email', $request->validated())) {
            // Sending the current email again cancels a pending change.
            if ($organization->pending_email !== null) {
                $this->clearPendingEmail($organization);
            }
        }

        return $this->success(
            new OrganizationResource($organization),
            $emailRequested
                ? 'Profile updated. Open the link we sent to your new email to confirm it.'
                : 'Profile updated successfully'
        );
    }

    /**
     * POST /api/v1/org/email/confirm  (public: opened from the mailbox)
     * Body: { token }. Moves the pending email into the login email.
     */
    public function confirmEmail(Request $request): JsonResponse
    {
        $token = (string) $request->input('token');

        $organization = $token === ''
            ? null
            : Organization::where('email_change_token', hash('sha256', $token))
                ->whereNotNull('pending_email')
                ->first();

        if (! $organization || $organization->email_change_expires_at?->isPast()) {
            return $this->error('This confirmation link is invalid or has expired.', 422);
        }

        $newEmail = $organization->pending_email;

        $taken = Organization::withTrashed()
            ->where('email', $newEmail)
            ->where('id', '!=', $organization->id)
            ->exists();

        if ($taken) {
            $this->clearPendingEmail($organization);

            return $this->error('This email is already registered to another account.', 422);
        }

        try {
            $organization->forceFill([
                'email' => $newEmail,
                'pending_email' => null,
                'email_change_token' => null,
                'email_change_expires_at' => null,
            ])->save();
        } catch (UniqueConstraintViolationException) {
            $this->clearPendingEmail($organization->fresh());

            return $this->error('This email is already registered to another account.', 422);
        }

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: 'Changed Email',
            location: AuditLog::LOCATION_SECURITY,
            actor: $organization,
            target: $organization,
            sensitive: true,
            details: 'Organization confirmed a new login email.',
        );

        return $this->success(new OrganizationResource($organization), 'Your email has been changed.');
    }

    private function requestEmailChange(Organization $organization, string $newEmail): void
    {
        $token = Str::random(64);

        $organization->forceFill([
            'pending_email' => $newEmail,
            'email_change_token' => hash('sha256', $token),
            'email_change_expires_at' => now()->addMinutes(self::EMAIL_CONFIRM_MINUTES),
        ])->save();

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: 'Requested Email Change',
            location: AuditLog::LOCATION_SETTINGS,
            actor: $organization,
            target: $organization,
            sensitive: true,
            details: 'Organization asked to change its login email. Waiting for confirmation.',
        );

        $link = config('app.frontend_org_confirm_email_url') . '?' . http_build_query(['token' => $token]);

        try {
            Mail::to($newEmail)->send(new EmailChangeConfirmMail($link));
            Mail::to($organization->email)->send(new EmailChangeNoticeMail($newEmail));
        } catch (\Throwable $e) {
            Log::warning('Org email change mail failed', ['organization_id' => $organization->id, 'error' => $e->getMessage()]);
        }
    }

    private function clearPendingEmail(Organization $organization): void
    {
        $organization->forceFill([
            'pending_email' => null,
            'email_change_token' => null,
            'email_change_expires_at' => null,
        ])->save();
    }

    /**
     * PATCH /api/v1/org/password
     * Needs the current password. Every OTHER session is signed out; the
     * one making the request stays logged in.
     */
    public function changePassword(ChangePasswordRequest $request): JsonResponse
    {
        /** @var Organization $organization */
        $organization = Auth::guard('organization')->user();

        $organization->update(['password' => $request->validated('password')]);

        $currentToken = $organization->currentAccessToken();
        $otherTokens = $organization->tokens();

        if ($currentToken instanceof PersonalAccessToken) {
            $otherTokens->where('id', '!=', $currentToken->id);
        }

        $otherTokens->delete();

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: 'Changed Password',
            location: AuditLog::LOCATION_SECURITY,
            actor: $organization,
            target: $organization,
            sensitive: true,
            details: 'Organization changed its password.',
        );

        return $this->success(null, 'Password changed successfully');
    }
}