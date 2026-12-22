<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Team\RespondToJoinRequest;
use App\Http\Resources\TeamJoinRequestResource;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Team;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Models\User;
use App\Notifications\PlatformNotification;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class TeamMembershipController extends Controller
{
    use ApiResponse;

    /**
     * POST /api/v1/teams/{team}/join
     *
     * Creates a pending membership AND a pending event registration
     * (so the request shows up in "My Requests" and the user can't
     * file requests with several teams of the same event at once).
     */
    public function join(Team $team): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        $event = $team->event;

        if (! $event || ! $event->isPublished() || ! $event->isCompetition()) {
            return $this->error('Team not found.', 404);
        }

        if ($event->competition && ! $event->competition->allowsTeams()) {
            return $this->error('This competition is for individual participants only.', 422);
        }

        if ($message = $event->registrationBlockedMessage()) {
            return $this->error($message, 422);
        }

        // An approved team that lost a member keeps that seat for a
        // replacement, so only the other cases need a free seat.
        $keepsASeat = $team->isApproved() && $team->reserved_seats > 0;

        if (! $keepsASeat && $event->isFull()) {
            return $this->error('This event is full.', 422);
        }

        // A person the organization rejected from this event can never
        // register again, in any way.
        if (EventRegistration::isBlockedFromEvent($event->id, $user->id)) {
            return $this->error('Your registration was rejected and you can no longer apply to this event.', 422);
        }

        if ($team->hasMember($user)) {
            return $this->error('You already have a pending request or membership in this team.', 422);
        }

        $hasActiveRegistration = EventRegistration::where('event_id', $event->id)
            ->where('user_id', $user->id)
            ->whereIn('status', [EventRegistration::STATUS_PENDING, EventRegistration::STATUS_CONFIRMED])
            ->exists();

        if ($hasActiveRegistration) {
            return $this->error(
                'You are already registered for this event. Cancel your registration first to join a team.',
                422
            );
        }

        DB::transaction(function () use ($team, $event, $user) {
            // Lock the team row so two simultaneous requests see consistent state.
            $locked = Team::whereKey($team->id)->lockForUpdate()->first();

            if (! $locked->canAcceptNewMember()) {
                abort(response()->json([
                    'success' => false,
                    'message' => 'This team is not accepting new members.',
                ], 422));
            }

            // updateOrCreate: allows re-requesting after a rejection / leaving.
            // requested_at set explicitly (booted() only covers INSERT).
            TeamMember::updateOrCreate(
                ['team_id' => $team->id, 'user_id' => $user->id],
                [
                    'role' => TeamMember::ROLE_MEMBER,
                    'status' => TeamMember::STATUS_PENDING,
                    'requested_at' => now(),
                    'responded_at' => null,
                ]
            );

            EventRegistration::updateOrCreate(
                ['event_id' => $event->id, 'user_id' => $user->id],
                [
                    'team_id' => $team->id,
                    'status' => EventRegistration::STATUS_PENDING,
                    'registered_at' => now(),
                ]
            );
        });

        // Tell the team leader a new request is waiting.
        PlatformNotification::send(
            User::find($team->created_by),
            'team_join_request',
            "{$user->name} asked to join your team \"{$team->name}\" for \"{$event->title}\".",
            PlatformNotification::context($event, $team) + ['student_name' => $user->name],
        );

        return $this->success([
            'team' => ['id' => $team->id, 'name' => $team->name],
            'event' => ['id' => $event->id, 'title' => $event->title, 'slug' => $event->slug],
            'status' => TeamMember::STATUS_PENDING,
        ], 'Join request sent. Waiting for the team leader to respond.', 201);
    }

    /**
     * DELETE /api/v1/teams/{team}/join
     * The requester withdraws their own pending request.
     */
    public function cancelJoin(Team $team): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        // Once registration has closed nobody can withdraw any more.
        if ($team->event?->registrationStatus() === Event::REGISTRATION_CLOSED) {
            return $this->error('Registration is closed, so you can no longer withdraw.', 422);
        }

        $membership = TeamMember::where('team_id', $team->id)
            ->where('user_id', $user->id)
            ->where('status', TeamMember::STATUS_PENDING)
            ->first();

        if (! $membership) {
            return $this->error('No pending request found.', 404);
        }

        DB::transaction(function () use ($membership, $team, $user) {
            $membership->update([
                'status' => TeamMember::STATUS_LEFT,
                'responded_at' => now(),
            ]);

            $this->cancelPendingRegistration($team, $user->id);
        });

        return $this->success(null, 'Join request cancelled.');
    }

    /**
     * GET /api/v1/teams/{team}/requests   (leader only)
     */
    public function requests(Team $team): JsonResponse
    {
        if (! $team->isLedBy(Auth::id())) {
            return $this->error('Only the team leader can view join requests.', 403);
        }

        $requests = $team->pendingRequests()
            ->with('user.skills')
            ->oldest('requested_at')
            ->get();

        return $this->success(TeamJoinRequestResource::collection($requests), 'Join requests retrieved');
    }

    /**
     * PATCH /api/v1/teams/{team}/requests/{member}   (leader only)
     * Body: { "action": "approve" | "reject" }
     */
    public function respond(RespondToJoinRequest $request, Team $team, TeamMember $member): JsonResponse
    {
        if (! $team->isLedBy(Auth::id())) {
            return $this->error('Only the team leader can respond to join requests.', 403);
        }

        // Prevent responding to a request that belongs to another team.
        if ($member->team_id !== $team->id) {
            return $this->error('Join request not found.', 404);
        }

        $approve = $request->validated()['action'] === 'approve';
        $joinedApprovedTeam = false;

        DB::transaction(function () use ($team, $member, $approve, &$joinedApprovedTeam) {
            $lockedTeam = Team::whereKey($team->id)->lockForUpdate()->first();
            $lockedMember = TeamMember::whereKey($member->id)->lockForUpdate()->first();

            if (! $lockedMember->isPending()) {
                abort(response()->json([
                    'success' => false,
                    'message' => "This request was already handled. Current status: {$lockedMember->status}",
                ], 422));
            }

            if ($approve) {
                if ($lockedTeam->isFull()) {
                    abort(response()->json([
                        'success' => false,
                        'message' => 'The team is already full.',
                    ], 422));
                }

                // Members plus pending invitations must still fit.
                if ($lockedTeam->seatsTakenOrPromised() >= $lockedTeam->max_members) {
                    abort(response()->json([
                        'success' => false,
                        'message' => 'The seats are taken by members and pending invitations. Cancel an invitation first.',
                    ], 422));
                }

                // A team the organization already approved takes the new
                // member in directly: the seat is the one the team kept, or
                // a free one, and registration must still be open.
                if ($lockedTeam->isApproved()) {
                    $event = Event::whereKey($lockedTeam->event_id)->lockForUpdate()->first();

                    if ($message = $event->registrationBlockedMessage()) {
                        abort(response()->json(['success' => false, 'message' => $message], 422));
                    }

                    if ($lockedTeam->reserved_seats > 0) {
                        $lockedTeam->decrement('reserved_seats');
                    } elseif ($event->isFull()) {
                        abort(response()->json(['success' => false, 'message' => 'This event is full.'], 422));
                    }

                    $joinedApprovedTeam = true;
                }

                $lockedMember->update([
                    'status' => TeamMember::STATUS_APPROVED,
                    'responded_at' => now(),
                ]);

                if ($joinedApprovedTeam) {
                    EventRegistration::where('team_id', $lockedTeam->id)
                        ->where('user_id', $lockedMember->user_id)
                        ->where('status', EventRegistration::STATUS_PENDING)
                        ->update([
                            'status' => EventRegistration::STATUS_CONFIRMED,
                            'rejection_reason' => null,
                            'reviewed_at' => now(),
                        ]);
                }

                // Before the team is approved the registration stays
                // pending: it is confirmed only when the organization
                // approves the team.

                // Team just filled up → stop showing it in "Available Teams".
                if ($lockedTeam->isFull()) {
                    $lockedTeam->update(['is_recruiting' => false]);
                }
            } else {
                $lockedMember->update([
                    'status' => TeamMember::STATUS_REJECTED,
                    'responded_at' => now(),
                ]);

                $this->cancelPendingRegistration($lockedTeam, $lockedMember->user_id);
            }
        });

        // On approval, cancel the student's other pending invitations for
        // this event so they stop holding seats in other teams.
        if ($approve) {
            TeamInvitation::cancelPendingForEvent(
                User::find($member->user_id),
                $team->event_id
            );
        }

        $member->refresh()->load('user');

        // The organization is only told about people joining a team it
        // already approved; it does not need to agree.
        if ($joinedApprovedTeam) {
            $team->loadMissing('event.organization');

            PlatformNotification::send(
                $team->event->organization,
                'team_member_joined',
                "{$member->user->name} joined the team \"{$team->name}\" in \"{$team->event->title}\".",
                PlatformNotification::context($team->event, $team) + ['student_name' => $member->user->name],
            );
        }

        // Tell the student what the leader decided.
        PlatformNotification::send(
            $member->user,
            $approve ? 'team_join_approved' : 'team_join_rejected',
            $approve
                ? "You were accepted into the team \"{$team->name}\"."
                : "Your request to join the team \"{$team->name}\" was declined.",
            PlatformNotification::context($team->event, $team),
        );

        return $this->success(
            new TeamJoinRequestResource($member),
            $approve ? 'Request approved.' : 'Request rejected.'
        );
    }

    /**
     * Cancels the user's pending registration only if it belongs to this team,
     * so we never touch an unrelated registration.
     */
    private function cancelPendingRegistration(Team $team, int $userId): void
    {
        EventRegistration::where('event_id', $team->event_id)
            ->where('user_id', $userId)
            ->where('team_id', $team->id)
            ->where('status', EventRegistration::STATUS_PENDING)
            ->update(['status' => EventRegistration::STATUS_CANCELLED]);
    }
}