<?php

namespace App\Http\Controllers\Api\V1\Organization;

use App\Http\Controllers\Controller;
use App\Http\Resources\OrganizationResource;
use App\Models\AuditLog;
use App\Models\Organization;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * The organization's logo and license document.
 *
 * The logo is public and can change any time. The license is private and
 * is checked by an admin once: it can only be uploaded or replaced while
 * the organization is still pending. After approval it is locked.
 */
class OrgFilesController extends Controller
{
    use ApiResponse;

    private const LOGO_MAX_KB = 2048;
    private const LICENSE_MAX_KB = 10240;

    /** POST /api/v1/org/profile/logo   (multipart, field "image") */
    public function uploadLogo(Request $request): JsonResponse
    {
        $organization = $this->organization();

        $validator = Validator::make($request->all(), [
            'image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:' . self::LOGO_MAX_KB],
        ], [
            'image.required' => 'Please choose an image.',
            'image.image' => 'The file must be an image.',
            'image.mimes' => 'The logo must be a JPG, PNG or WEBP file.',
            'image.max' => 'The logo must not be larger than 2 MB.',
        ]);

        if ($validator->fails()) {
            return $this->validationError($validator->errors());
        }

        $old = $organization->logo;

        $organization->forceFill(['logo' => $request->file('image')->store('logos', 'public')])->save();

        $this->deleteFile('public', $old);

        return $this->success(new OrganizationResource($organization), 'Logo saved successfully');
    }

    /** DELETE /api/v1/org/profile/logo */
    public function deleteLogo(): JsonResponse
    {
        $organization = $this->organization();
        $old = $organization->logo;

        $organization->forceFill(['logo' => null])->save();

        $this->deleteFile('public', $old);

        return $this->success(new OrganizationResource($organization), 'Logo removed');
    }

    /** POST /api/v1/org/profile/license   (multipart, field "license": PDF, up to 10 MB) */
    public function uploadLicense(Request $request): JsonResponse
    {
        $organization = $this->organization();

        if ($organization->status !== Organization::STATUS_PENDING) {
            return $this->error(
                'The license document was already reviewed and can no longer be changed.',
                403
            );
        }

        $validator = Validator::make($request->all(), [
            'license' => ['required', 'file', 'mimes:pdf', 'max:' . self::LICENSE_MAX_KB],
        ], [
            'license.required' => 'Please choose the license document.',
            'license.mimes' => 'The license must be a PDF file.',
            'license.max' => 'The license must not be larger than 10 MB.',
        ]);

        if ($validator->fails()) {
            return $this->validationError($validator->errors());
        }

        $old = $organization->license_document;

        // Private disk: never reachable through a public URL.
        $organization->forceFill([
            'license_document' => $request->file('license')->store('licenses', 'local'),
        ])->save();

        $this->deleteFile('local', $old);

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: 'Uploaded Organization License',
            location: AuditLog::LOCATION_SETTINGS,
            actor: $organization,
            target: $organization,
            sensitive: true,
            details: 'Organization uploaded its license document.',
        );

        return $this->success(new OrganizationResource($organization), 'License document saved successfully');
    }

    /** GET /api/v1/org/profile/license   (the owner downloads its own license) */
    public function downloadLicense(): StreamedResponse|JsonResponse
    {
        $organization = $this->organization();

        if (! $organization->license_document
            || ! Storage::disk('local')->exists($organization->license_document)) {
            return $this->error('You have not uploaded a license document yet.', 404);
        }

        return Storage::disk('local')->download(
            $organization->license_document,
            'license-' . $organization->slug . '.pdf'
        );
    }

    private function organization(): Organization
    {
        /** @var Organization $organization */
        $organization = Auth::guard('organization')->user();

        return $organization;
    }

    private function deleteFile(string $disk, ?string $path): void
    {
        if ($path && Storage::disk($disk)->exists($path)) {
            Storage::disk($disk)->delete($path);
        }
    }
}