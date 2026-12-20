<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\RejectOrganizationRequest;
use App\Http\Requests\Admin\UserRestrictionRequest;
use App\Http\Resources\AdminOrganizationResource;
use App\Mail\OrganizationApprovedMail;
use App\Mail\OrganizationRejectedMail;
use App\Mail\OrganizationStatusMail;
use App\Models\AuditLog;
use App\Models\Event;
use App\Models\Organization;
use App\Notifications\PlatformNotification;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class OrganizationManagementController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/v1/admin/organizations
     * GET /api/v1/admin/organizations?status=approved
     *
     * status: pending (the default), approved, rejected, suspended, or all.
     * Only organizations that finished their registration are listed: one
     * that never sent its verification request is not pending, approved or
     * rejected, so it is never shown (see Organization::scopeRegistrationCompleted).
     *
     * meta.summary has the four cards: pending, approved, rejected, suspended
     * (platform totals, not affected by the status filter).
     */
    public function index(Request $request): JsonResponse
    {
        $query = Organization::query()
            ->registrationCompleted()
            ->with('documents')
            ->withCount($this->eventsCount());

        $status = $request->query('status', Organization::STATUS_PENDING);

        if ($status !== 'all') {
            $query->where('status', $status);
        }

        $organizations = $query->latest()->paginate(15);

        // Wrap each item through the Resource — never leak raw models
        // (password, admin_notes, deleted_at, etc.) even in a paginated list.
        $organizations->through(fn (Organization $org) => new AdminOrganizationResource($org));

        $payload = $this->successWithPagination($organizations, 'Organizations retrieved')->getData(true);
        $payload['meta']['summary'] = $this->summary();

        return response()->json($payload);
    }

    /**
     * GET /api/v1/admin/organizations/{organization}
     * Full detail view — needed before the admin decides to approve/reject.
     */
    public function show(Organization $organization): JsonResponse
    {
        return $this->success(new AdminOrganizationResource($this->withDetails($organization)));
    }

    /**
     * The numbers above the list. Only organizations that finished their
     * registration are counted.
     *
     * @return array<string, int>
     */
    private function summary(): array
    {
        $counts = Organization::query()
            ->registrationCompleted()
            ->selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        return [
            'pending' => (int) ($counts[Organization::STATUS_PENDING] ?? 0),
            'approved' => (int) ($counts[Organization::STATUS_APPROVED] ?? 0),
            'suspended' => (int) ($counts[Organization::STATUS_SUSPENDED] ?? 0),
            'rejected' => (int) ($counts[Organization::STATUS_REJECTED] ?? 0),
        ];
    }

    /**
     * The count of events that make an organization's "previous events":
     * published and completed ones.
     *
     * @return array<string, \Closure>
     */
    private function eventsCount(): array
    {
        return [
            'events as events_count' => fn ($query) => $query->whereIn('status', [
                Event::STATUS_PUBLISHED,
                Event::STATUS_COMPLETED,
            ]),
        ];
    }

    /** Loads what the review cards and the document window need. */
    private function withDetails(Organization $organization): Organization
    {
        return $organization->load('documents')->loadCount($this->eventsCount());
    }

    /**
     * PATCH /api/v1/admin/organizations/{organization}/approve
     */
    public function approve(Organization $organization): JsonResponse
    {
        if ($organization->status === Organization::STATUS_APPROVED) {
            return $this->error('This organization is already approved.', 422);
        }

        $organization->update([
            'status' => Organization::STATUS_APPROVED,
            'verified_at' => now(),
            'admin_notes' => null,
        ]);

        AuditLog::record(
            type: AuditLog::TYPE_APPROVE,
            action: 'Approved Organization',
            location: AuditLog::LOCATION_ORGANIZATIONS,
            actor: Auth::user(),
            target: $organization,
            details: 'Organization application was reviewed and approved.',
        );

        $this->notifyApproved($organization);

        return $this->success(
            new AdminOrganizationResource($this->withDetails($organization)),
            'Organization approved successfully'
        );
    }

    /**
     * PATCH /api/v1/admin/organizations/{organization}/reject
     */
    public function reject(RejectOrganizationRequest $request, Organization $organization): JsonResponse
    {
        if ($organization->status === Organization::STATUS_REJECTED) {
            return $this->error('This organization is already rejected.', 422);
        }

        $organization->update([
            'status' => Organization::STATUS_REJECTED,
            'admin_notes' => $request->validated('admin_notes'),
            'verified_at' => null,
            'rejection_count' => $organization->rejection_count + 1,
        ]);

        $this->notifyRejected($organization, $request->validated('admin_notes'));

        AuditLog::record(
            type: AuditLog::TYPE_REJECT,
            action: 'Rejected Organization',
            location: AuditLog::LOCATION_ORGANIZATIONS,
            actor: Auth::user(),
            target: $organization,
            details: $request->validated('admin_notes'),
        );

        return $this->success(
            new AdminOrganizationResource($this->withDetails($organization)),
            'Organization rejected'
        );
    }

    /**
     * PATCH /api/v1/admin/organizations/{organization}/suspend
     *
     * Suspends an approved organization: it can no longer sign in until an
     * admin reactivates it. A reason is required (min 5 characters), the
     * organization's tokens are revoked, an email is sent, and the action
     * is recorded in the audit log.
     */
    public function suspend(UserRestrictionRequest $request, Organization $organization): JsonResponse
    {
        if ($organization->status !== Organization::STATUS_APPROVED) {
            return $this->error('Only approved organizations can be suspended.', 422);
        }

        $this->restrict(
            $organization,
            Organization::STATUS_SUSPENDED,
            'Suspended Organization',
            $request->validated('reason'),
        );

        return $this->success(
            new AdminOrganizationResource($this->withDetails($organization->fresh())),
            'Organization suspended successfully'
        );
    }

    /**
     * PATCH /api/v1/admin/organizations/{organization}/activate
     *
     * Reactivates a suspended organization (status goes back to approved).
     */
    public function activate(Organization $organization): JsonResponse
    {
        if ($organization->status !== Organization::STATUS_SUSPENDED) {
            return $this->error('Only suspended organizations can be activated.', 422);
        }

        $organization->update(['status' => Organization::STATUS_APPROVED]);

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: 'Activated Organization',
            location: AuditLog::LOCATION_ORGANIZATIONS,
            actor: Auth::user(),
            target: $organization,
            details: 'Organization account was reactivated by an admin.',
            metadata: ['status' => Organization::STATUS_APPROVED],
        );

        $this->emailStatusChange($organization, Organization::STATUS_APPROVED);

        return $this->success(
            new AdminOrganizationResource($this->withDetails($organization->fresh())),
            'Organization activated successfully'
        );
    }

    /**
     * DELETE /api/v1/admin/organizations/{organization}
     * Body (optional): { "reason": "..." }
     *
     * Soft delete: the organization disappears and can no longer sign in,
     * but the row stays (history). Its tokens are revoked first.
     */
    public function destroy(Request $request, Organization $organization): JsonResponse
    {
        $reason = $request->validate(['reason' => ['nullable', 'string', 'max:500']])['reason'] ?? null;

        DB::transaction(function () use ($organization) {
            $organization->tokens()->delete();
            $organization->delete();
        });

        AuditLog::record(
            type: AuditLog::TYPE_DELETE,
            action: 'Deleted Organization',
            location: AuditLog::LOCATION_ORGANIZATIONS,
            actor: Auth::user(),
            target: $organization,
            sensitive: true,
            details: $reason ?: 'Organization was deleted by an admin.',
        );

        return $this->success(null, 'Organization deleted successfully');
    }

    /**
     * Changes the status AND signs the organization out everywhere. The
     * status is only checked at login, so without deleting the tokens a
     * suspended organization that is already signed in could keep using
     * the API.
     */
    private function restrict(Organization $organization, string $status, string $action, string $reason): void
    {
        DB::transaction(function () use ($organization, $status) {
            $organization->update(['status' => $status]);
            $organization->tokens()->delete();
        });

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: $action,
            location: AuditLog::LOCATION_ORGANIZATIONS,
            actor: Auth::user(),
            target: $organization,
            sensitive: true,
            details: $reason,
            metadata: ['status' => $status],
        );

        $this->emailStatusChange($organization, $status, $reason);
    }

    /**
     * Emails the organization about the decision. A mail problem is only
     * logged: the suspension / reactivation has already happened and must
     * not fail because of it.
     */
    private function emailStatusChange(Organization $organization, string $status, ?string $reason = null): void
    {
        try {
            Mail::to($organization->email)->send(
                new OrganizationStatusMail($organization->name, $status, $reason)
            );
        } catch (Throwable $e) {
            Log::warning('Organization status email failed', [
                'organization_id' => $organization->id,
                'status' => $status,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Tells the organization it was approved (email + in-app notification).
     * The approval is already saved, so a failure here is only logged.
     */
    private function notifyApproved(Organization $organization): void
    {
        try {
            Mail::to($organization->email)->send(new OrganizationApprovedMail($organization->name));
        } catch (Throwable $e) {
            report($e);
        }

        PlatformNotification::send(
            $organization,
            'organization_approved',
            'Your organization has been approved. You can now publish events.',
            ['organization_name' => $organization->name],
        );
    }

    /**
     * Tells the organization why it was rejected (email with a note about
     * the one retry + in-app notification). A failure here is only logged.
     */
    private function notifyRejected(Organization $organization, string $reason): void
    {
        $canReapply = $organization->canReapply();

        try {
            Mail::to($organization->email)->send(new OrganizationRejectedMail(
                $organization->name,
                $reason,
                $canReapply,
            ));
        } catch (Throwable $e) {
            report($e);
        }

        PlatformNotification::send(
            $organization,
            'organization_rejected',
            "Your organization request was not approved. Reason: {$reason}",
            [
                'organization_name' => $organization->name,
                'reason' => $reason,
                'can_reapply' => $canReapply,
            ],
        );
    }

    /**
     * GET /api/v1/admin/organizations/{organization}/license
     *
     * Streams the license document file directly to the admin.
     * This is the ONLY way to access this file — it's never exposed
     * as a public asset() URL (see OrganizationResource).
     */
    public function downloadLicense(Organization $organization): StreamedResponse|JsonResponse
    {
        if (! $organization->license_document) {
            return $this->error('This organization has no license document uploaded.', 404);
        }

        if (! Storage::disk('local')->exists($organization->license_document)) {
            return $this->error('License document file not found on server.', 404);
        }

        // Sensitive: a private document leaves the server.
        AuditLog::record(
            type: AuditLog::TYPE_EXPORT,
            action: 'Downloaded Organization License',
            location: AuditLog::LOCATION_ORGANIZATIONS,
            actor: Auth::user(),
            target: $organization,
            sensitive: true,
            details: 'Organization license document was downloaded.',
        );

        return Storage::disk('local')->download(
            $organization->license_document,
            'license-' . $organization->slug . '.pdf'
        );
    }
}