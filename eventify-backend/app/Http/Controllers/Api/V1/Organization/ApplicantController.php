<?php

namespace App\Http\Controllers\Api\V1\Organization;

use App\Http\Controllers\Controller;
use App\Http\Requests\Organization\RejectApplicantRequest;
use App\Http\Resources\EventRegistrationResource;
use App\Models\AuditLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\User;
use App\Notifications\PlatformNotification;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ApplicantController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/v1/org/events/{event}/registrations
     * GET /api/v1/org/events/{event}/registrations?status=pending
     * Lists the students who applied to one of the organization's events.
     */
    public function index(Request $request, Event $event): JsonResponse
    {
        if ($forbidden = $this->ensureOwnsEvent($event)) {
            return $forbidden;
        }

        $scope = $this->scope($request);

        $query = EventRegistration::where('event_id', $event->id)
            ->with('user.skills');

        // individuals = people who applied alone; teams = members of teams.
        if ($scope === 'individuals') {
            $query->whereNull('team_id');
        } elseif ($scope === 'teams') {
            $query->whereNotNull('team_id');
        }

        // An unknown status value is ignored (same as other list filters).
        $status = $request->query('status');
        if (in_array($status, [
            EventRegistration::STATUS_PENDING,
            EventRegistration::STATUS_CONFIRMED,
            EventRegistration::STATUS_REJECTED,
            EventRegistration::STATUS_CANCELLED,
        ], true)) {
            $query->where('status', $status);
        }

        $registrations = $query->latest()->paginate(15);

        $registrations->through(fn (EventRegistration $r) => new EventRegistrationResource($r));

        $payload = $this->successWithPagination($registrations, 'Applicants retrieved')->getData(true);

        // The numbers on the status tabs. They always count the whole
        // event, whatever status is being shown right now.
        $payload['meta']['counts'] = $this->statusCounts($event, $scope);

        return response()->json($payload);
    }

    /**
     * GET /api/v1/org/events/{event}/applicants/{user}/cv
     *
     * Downloads the CV of a student who applied to one of the organization's
     * events. The CV is private (stored on the local disk), so only the
     * organization that owns the event can download it, and only for a
     * student who actually has a registration on that event.
     */
    public function downloadCv(Event $event, User $user): StreamedResponse|JsonResponse
    {
        if ($forbidden = $this->ensureOwnsEvent($event)) {
            return $forbidden;
        }

        $applied = EventRegistration::where('event_id', $event->id)
            ->where('user_id', $user->id)
            ->exists();

        if (! $applied) {
            return $this->error('This student did not apply to this event.', 404);
        }

        if (! $user->cv_path || ! Storage::disk('local')->exists($user->cv_path)) {
            return $this->error('This applicant has not uploaded a CV.', 404);
        }

        return Storage::disk('local')->download($user->cv_path, $user->cv_original_name ?: 'cv');
    }

    /** "individuals" or "teams"; anything else means no filter. */
    private function scope(Request $request): ?string
    {
        $scope = $request->query('scope');

        return in_array($scope, ['individuals', 'teams'], true) ? $scope : null;
    }

    /**
     * @return array<string, int>
     */
    private function statusCounts(Event $event, ?string $scope = null): array
    {
        $byStatus = EventRegistration::where('event_id', $event->id)
            ->when($scope === 'individuals', fn ($q) => $q->whereNull('team_id'))
            ->when($scope === 'teams', fn ($q) => $q->whereNotNull('team_id'))
            ->selectRaw('status, count(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $counts = [];

        foreach ([
            EventRegistration::STATUS_PENDING,
            EventRegistration::STATUS_CONFIRMED,
            EventRegistration::STATUS_REJECTED,
            EventRegistration::STATUS_CANCELLED,
        ] as $status) {
            $counts[$status] = (int) ($byStatus[$status] ?? 0);
        }

        return ['all' => array_sum($counts)] + $counts;
    }

    /**
     * PATCH /api/v1/org/events/{event}/registrations/{registration}/approve
     * Only a pending registration can be approved.
     */
    public function approve(Event $event, EventRegistration $registration): JsonResponse
    {
        if ($error = $this->ensureCanReview($event, $registration)) {
            return $error;
        }

        $full = false;

        $reviewed = DB::transaction(function () use ($event, $registration, &$full) {
            // Lock the event so two approvals at the same moment cannot
            // both take the last seat.
            $locked = Event::whereKey($event->id)->lockForUpdate()->first();

            if ($locked && $locked->isFull()) {
                $full = true;

                return null;
            }

            return $this->review($registration, fn () => [
                'status' => EventRegistration::STATUS_CONFIRMED,
                'rejection_reason' => null,
                'reviewed_at' => now(),
            ]);
        });

        if ($full) {
            return $this->error('This event is full. Raise the capacity before approving more people.', 422);
        }

        if (! $reviewed) {
            return $this->error('Only pending registrations can be approved.', 422);
        }

        AuditLog::record(
            type: AuditLog::TYPE_APPROVE,
            action: 'Approved Applicant',
            location: AuditLog::LOCATION_EVENTS,
            actor: Auth::guard('organization')->user(),
            target: $event,
            details: 'Organization approved a student registration.',
        );

        $reviewed->load('user');

        PlatformNotification::send(
            $reviewed->user,
            'registration_approved',
            "You are registered and accepted for \"{$event->title}\".",
            PlatformNotification::context($event),
        );

        return $this->success(new EventRegistrationResource($reviewed), 'Applicant approved successfully');
    }

    /**
     * PATCH /api/v1/org/events/{event}/registrations/{registration}/reject
     * Only a pending registration can be rejected. The reason is optional.
     * A rejection is final: the student cannot apply to this event again.
     */
    public function reject(RejectApplicantRequest $request, Event $event, EventRegistration $registration): JsonResponse
    {
        if ($error = $this->ensureCanReview($event, $registration)) {
            return $error;
        }

        $reason = filled($request->validated('reason')) ? trim($request->validated('reason')) : null;

        $reviewed = $this->review($registration, fn (EventRegistration $fresh) => [
            'status' => EventRegistration::STATUS_REJECTED,
            'rejection_reason' => $reason,
            'rejection_count' => $fresh->rejection_count + 1,
            'reviewed_at' => now(),
        ]);

        if (! $reviewed) {
            return $this->error('Only pending registrations can be rejected.', 422);
        }

        AuditLog::record(
            type: AuditLog::TYPE_REJECT,
            action: 'Rejected Applicant',
            location: AuditLog::LOCATION_EVENTS,
            actor: Auth::guard('organization')->user(),
            target: $event,
            details: $reason ?? 'Organization rejected a student registration.',
        );

        $reviewed->load('user');

        PlatformNotification::send(
            $reviewed->user,
            'registration_rejected',
            "Your registration for \"{$event->title}\" was not accepted."
                . ($reason ? " Reason: {$reason}" : ''),
            PlatformNotification::context($event) + ['reason' => $reason],
        );

        return $this->success(new EventRegistrationResource($reviewed), 'Applicant rejected successfully');
    }

    /**
     * Re-reads the registration under a row lock and applies the changes
     * only if it is STILL pending. This stops a double click (or two
     * requests at once) from, for example, rejecting an already approved
     * registration. Returns null when it is no longer pending.
     */
    private function review(EventRegistration $registration, callable $changes): ?EventRegistration
    {
        return DB::transaction(function () use ($registration, $changes) {
            $fresh = EventRegistration::whereKey($registration->id)->lockForUpdate()->first();

            if (! $fresh || ! $fresh->isPending()) {
                return null;
            }

            $fresh->update($changes($fresh));

            return $fresh;
        });
    }

    /**
     * The event must belong to the logged-in organization, and the
     * registration must belong to that event. Once the event has started,
     * pending registrations can no longer be reviewed.
     */
    private function ensureCanReview(Event $event, EventRegistration $registration): ?JsonResponse
    {
        if ($forbidden = $this->ensureOwnsEvent($event)) {
            return $forbidden;
        }

        if ($event->start_date && $event->start_date->isPast()) {
            return $this->error('This event has already started, so registrations can no longer be reviewed.', 422);
        }

        if ($registration->event_id !== $event->id) {
            return $this->error('Registration not found for this event.', 404);
        }

        // A team registration belongs to the team: its leader approves or
        // rejects the member, and that decision confirms the registration.
        // The organization must not change it behind the leader's back.
        if ($registration->team_id !== null) {
            return $this->error('Team registrations are managed by the team leader.', 422);
        }

        return null;
    }

    private function ensureOwnsEvent(Event $event): ?JsonResponse
    {
        $organization = Auth::guard('organization')->user();

        if ($event->organization_id !== $organization->id) {
            return $this->error('Forbidden. This event does not belong to your organization.', 403);
        }

        return null;
    }
}