<?php

namespace App\Http\Controllers\Api\V1\Organization;

use App\Http\Controllers\Controller;
use App\Http\Requests\Team\RejectTeamRequest;
use App\Http\Resources\TeamResource;
use App\Models\AuditLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Team;
use App\Models\TeamMember;
use App\Notifications\PlatformNotification;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * The organization reviews TEAMS as a whole (competitions). Individual
 * applicants are handled by ApplicantController.
 */
class TeamReviewController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/v1/org/events/{event}/teams
     * GET /api/v1/org/events/{event}/teams?status=approved
     *
     * Teams that were submitted for this competition. The default filter
     * is "submitted" (waiting for a decision). Drafts are never listed: the
     * leader has not sent them to the organization yet. Closed (cancelled)
     * teams are not listed as "submitted" either — there is nothing to
     * review any more.
     */
    public function index(Request $request, Event $event): JsonResponse
    {
        if ($forbidden = $this->ensureOwnsEvent($event)) {
            return $forbidden;
        }

        $status = $request->query('status');

        if (! in_array($status, [
            Team::SUBMISSION_SUBMITTED,
            Team::SUBMISSION_APPROVED,
            Team::SUBMISSION_REJECTED,
        ], true)) {
            $status = Team::SUBMISSION_SUBMITTED;
        }

        $teams = Team::where('event_id', $event->id)
            ->where('submission_status', $status)
            // A closed team (cancelled at the deadline) is no longer waiting
            // for the organization's decision.
            ->when($status === Team::SUBMISSION_SUBMITTED, fn ($q) => $q->where('status', Team::STATUS_OPEN))
            ->withCount('approvedMembers')
            ->with(['leader', 'skills', 'approvedMembers.user', 'event.competition'])
            ->latest('submitted_at')
            ->paginate(15);

        $teams->through(fn (Team $team) => new TeamResource($team));

        return $this->successWithPagination($teams, 'Teams retrieved');
    }

    /**
     * PATCH /api/v1/org/events/{event}/teams/{team}/approve
     *
     * Approves the whole team: every approved member's registration
     * becomes confirmed, and each member gets their own notification.
     */
    public function approve(Event $event, Team $team): JsonResponse
    {
        if ($error = $this->ensureCanReview($event, $team)) {
            return $error;
        }

        $memberUsers = $this->review($team, function (Team $locked) use ($event) {
            $memberIds = $locked->approvedMembers()->pluck('user_id');

            // The whole team is accepted or none of it: when the seats left
            // cannot take every member, nothing changes.
            $lockedEvent = Event::whereKey($event->id)->lockForUpdate()->first();

            if ($lockedEvent && $lockedEvent->capacity !== null) {
                $needed = EventRegistration::where('team_id', $locked->id)
                    ->whereIn('user_id', $memberIds)
                    ->where('status', EventRegistration::STATUS_PENDING)
                    ->count();
                $left = $lockedEvent->freeSeats();

                if ($needed > $left) {
                    abort(response()->json([
                        'success' => false,
                        'message' => "Not enough seats: this team has {$needed} members to accept but only {$left} seats are left.",
                    ], 422));
                }
            }

            $locked->update([
                'submission_status' => Team::SUBMISSION_APPROVED,
                'reviewed_at' => now(),
                'rejection_reason' => null,
                'reserved_seats' => 0,
            ]);

            EventRegistration::where('team_id', $locked->id)
                ->whereIn('user_id', $memberIds)
                ->where('status', EventRegistration::STATUS_PENDING)
                ->update([
                    'status' => EventRegistration::STATUS_CONFIRMED,
                    'rejection_reason' => null,
                    'reviewed_at' => now(),
                ]);
        });

        if ($memberUsers === null) {
            return $this->error('Only submitted teams can be approved.', 422);
        }

        foreach ($memberUsers as $user) {
            PlatformNotification::send(
                $user,
                'team_approved',
                "Your team \"{$team->name}\" was approved for \"{$event->title}\". Your registration is confirmed.",
                PlatformNotification::context($event, $team),
            );
        }

        AuditLog::record(
            type: AuditLog::TYPE_APPROVE,
            action: 'Approved Team',
            location: AuditLog::LOCATION_EVENTS,
            actor: Auth::guard('organization')->user(),
            target: $event,
            details: "Organization approved the team \"{$team->name}\".",
            metadata: ['team_id' => $team->id, 'team_name' => $team->name],
        );

        return $this->success($this->resource($team), 'Team approved successfully');
    }

    /**
     * PATCH /api/v1/org/events/{event}/teams/{team}/reject
     * Body: { "reason": "..." }
     *
     * The rejection is final. Every member of the team (the leader too,
     * and members who were already accepted) is rejected for this event
     * and cannot register again, alone or in another team. The reason is
     * optional.
     */
    public function reject(RejectTeamRequest $request, Event $event, Team $team): JsonResponse
    {
        if ($error = $this->ensureCanReview($event, $team)) {
            return $error;
        }

        $reason = filled($request->validated('reason')) ? trim($request->validated('reason')) : null;

        $memberUsers = $this->review($team, function (Team $locked) use ($reason) {
            $memberIds = $locked->approvedMembers()->pluck('user_id');

            $locked->update([
                'submission_status' => Team::SUBMISSION_REJECTED,
                'reviewed_at' => now(),
                'rejection_reason' => $reason,
                'is_recruiting' => false,
            ]);

            // Everyone in the team is rejected for good.
            EventRegistration::where('team_id', $locked->id)
                ->whereIn('user_id', $memberIds)
                ->whereIn('status', [EventRegistration::STATUS_PENDING, EventRegistration::STATUS_CONFIRMED])
                ->update([
                    'status' => EventRegistration::STATUS_REJECTED,
                    'rejection_reason' => $reason,
                    'rejection_count' => DB::raw('rejection_count + 1'),
                    'reviewed_at' => now(),
                ]);

            // People who were still waiting to join have no team to join
            // any more; their request ends without a rejection against them.
            $waiting = $locked->pendingRequests()->pluck('user_id');

            $locked->pendingRequests()->update([
                'status' => TeamMember::STATUS_REJECTED,
                'responded_at' => now(),
            ]);

            EventRegistration::where('team_id', $locked->id)
                ->whereIn('user_id', $waiting)
                ->where('status', EventRegistration::STATUS_PENDING)
                ->update(['status' => EventRegistration::STATUS_CANCELLED]);
        });

        if ($memberUsers === null) {
            return $this->error('Only submitted teams can be rejected.', 422);
        }

        foreach ($memberUsers as $user) {
            PlatformNotification::send(
                $user,
                'team_rejected',
                "Your team \"{$team->name}\" was not approved for \"{$event->title}\"."
                    . ($reason ? " Reason: {$reason}" : ''),
                PlatformNotification::context($event, $team) + ['reason' => $reason],
            );
        }

        AuditLog::record(
            type: AuditLog::TYPE_REJECT,
            action: 'Rejected Team',
            location: AuditLog::LOCATION_EVENTS,
            actor: Auth::guard('organization')->user(),
            target: $event,
            details: $reason ?? "Organization rejected the team \"{$team->name}\".",
            metadata: ['team_id' => $team->id, 'team_name' => $team->name],
        );

        return $this->success($this->resource($team), 'Team rejected');
    }

    /**
     * Applies the change under a row lock, only if the team is STILL
     * submitted (stops a double click from deciding twice). Returns the
     * users of the approved members, or null when it was not submitted.
     *
     * @return \Illuminate\Support\Collection<int, \App\Models\User>|null
     */
    private function review(Team $team, callable $changes)
    {
        return DB::transaction(function () use ($team, $changes) {
            $locked = Team::whereKey($team->id)->lockForUpdate()->first();

            if (! $locked || ! $locked->isSubmitted()) {
                return null;
            }

            $changes($locked);

            return $locked->approvedMembers()->with('user')->get()->pluck('user')->filter();
        });
    }

    private function resource(Team $team): TeamResource
    {
        $team->refresh()->loadCount('approvedMembers');
        $team->load(['leader', 'skills', 'approvedMembers.user', 'event.competition']);

        return new TeamResource($team);
    }

    private function ensureCanReview(Event $event, Team $team): ?JsonResponse
    {
        if ($forbidden = $this->ensureOwnsEvent($event)) {
            return $forbidden;
        }

        // Once the event has started, teams can no longer be reviewed.
        if ($event->start_date && $event->start_date->isPast()) {
            return $this->error('This event has already started, so teams can no longer be reviewed.', 422);
        }

        if ($team->event_id !== $event->id) {
            return $this->error('Team not found for this event.', 404);
        }

        // A closed team (cancelled at the deadline) is final.
        if (! $team->isOpen()) {
            return $this->error('This team was cancelled and can no longer be reviewed.', 422);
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