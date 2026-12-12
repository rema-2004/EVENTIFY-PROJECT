<?php

namespace App\Http\Controllers\Api\V1\Organization;

use App\Http\Controllers\Controller;
use App\Http\Requests\Organization\SubmitVerificationRequest;
use App\Http\Resources\OrganizationResource;
use App\Models\AuditLog;
use App\Models\Organization;
use App\Notifications\PlatformNotification;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;

/**
 * Step 2 of organization sign-up: one request with the details and one PDF.
 * The token from registration only works here, and is revoked afterwards.
 */
class VerificationController extends Controller
{
    use ApiResponse;

    /** POST /api/v1/org/verification   (multipart) */
    public function store(SubmitVerificationRequest $request): JsonResponse
    {
        /** @var Organization $organization */
        $organization = Auth::guard('organization')->user();

        if (! $organization->isUnsubmitted()) {
            return $this->error('The verification request was already submitted.', 409);
        }

        $file = $request->file('document');
        $path = $file->store('licenses', 'local');

        $organization->forceFill(array_merge(
            $request->safe()->only([
                'type', 'description', 'website', 'city', 'country',
                'representative_name', 'representative_title', 'representative_phone',
            ]),
            [
                'license_document' => $path,
                'verification_submitted_at' => now(),
                'authority_confirmed_at' => now(),
                'accuracy_confirmed_at' => now(),
            ],
        ))->save();

        $organization->documents()->create([
            'kind' => 'verification',
            'path' => $path,
            'original_name' => $file->getClientOriginalName(),
            'mime_type' => $file->getClientMimeType(),
            'size' => $file->getSize(),
        ]);

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: 'Submitted Organization Verification',
            location: AuditLog::LOCATION_ORGANIZATIONS,
            actor: $organization,
            target: $organization,
            sensitive: true,
            details: 'Organization sent its verification request and is awaiting admin review.',
        );

        // Every admin hears about it. rejection_count > 0 means the
        // organization was rejected before and applied again.
        PlatformNotification::sendToAdmins(
            'organization_verification_submitted',
            "{$organization->name} sent its verification request and is waiting for review.",
            [
                'organization_id' => $organization->id,
                'organization_name' => $organization->name,
                'is_reapplication' => (int) $organization->rejection_count > 0,
            ],
        );

        // The sign-up token has done its job; login stays closed until approval.
        $organization->tokens()->delete();

        return $this->success(
            new OrganizationResource($organization->fresh()),
            'Your request was submitted. We will review it and email you the result.'
        );
    }
}