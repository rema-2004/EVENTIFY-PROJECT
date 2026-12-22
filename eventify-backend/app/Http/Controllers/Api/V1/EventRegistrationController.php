<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\EventRegistrationResource;
use App\Models\AuditLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Team;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Models\User;
use App\Notifications\PlatformNotification;
use App\Traits\ApiResponse;
use App\Traits\ResolvesStudent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class EventRegistrationController extends Controller
{
    use ApiResponse;
    use ResolvesStudent;

    /**
     * POST /api/v1/events/{event}/register
     *
     * Handles the SIMPLE registration path: an individual student applies
     * to an event. The registration starts as "pending" and waits for the
     * organization to approve or reject it.
     * Team-based competition entry (create/join a team) is handled by
     * separate endpoints in TeamController — those create their own
     * event_registrations row with team_id set, not this one.
     */
    public function register(Event $event): JsonResponse
    {
        $user = $this->student();

        if (! $user) {
            return $this->notStudent();
        }

        if (! $event->isPublished()) {
            // Same generic message as the public show() — don't reveal
            // whether an unpublished event exists.
            return $this->error('Event not found.', 404);
        }

        if ($message = $event->registrationBlockedMessage()) {
            return $this->error($message, 422);
        }

        if ($event->isFull()) {
            return $this->error('This event is full.', 422);
        }

        // A team-only competition can't be joined as an individual.
        // (Older competitions have no participation_type, which counts
        // as "both", so allowsSolo() is true for them.)
        if ($event->isCompetition()) {
            $event->loadMissing('competition');

            if ($event->competition && ! $event->competition->allowsSolo()) {
                return $this->error('This competition requires a team.', 422);
            }
        }

        $existing = EventRegistration::where('event_id', $event->id)
            ->where('user_id', $user->id)
            ->first();

        if ($existing && $existing->isActive()) {
            return $this->error('You are already registered for this event.', 422);
        }

        // A student rejected the maximum number of times can't apply again.
        // This MUST run before updateOrCreate below, otherwise the rejected
        // row would be silently reset back to "pending".
        if ($existing && $existing->isPermanentlyRejected()) {
            return $this->error('Your registration was rejected and you can no longer apply to this event.', 422);
        }

        // updateOrCreate — reuses the row if the user previously cancelled
        // or was rejected (once), instead of hitting the
        // unique(event_id, user_id) constraint. The review fields are
        // cleared for the new attempt; rejection_count is NOT touched,
        // so earlier rejections still count.
        // registered_at is set explicitly: the model's booted() only
        // fires on INSERT, not on this UPDATE path.
        $registration = EventRegistration::updateOrCreate(
            ['event_id' => $event->id, 'user_id' => $user->id],
            [
                'team_id' => null,
                'status' => EventRegistration::STATUS_PENDING,
                'registered_at' => now(),
                'rejection_reason' => null,
                'reviewed_at' => null,
            ]
        );

        AuditLog::record(
            type: AuditLog::TYPE_CREATE,
            action: 'Registered for Event',
            location: AuditLog::LOCATION_EVENTS,
            actor: $user,
            target: $event,
            details: 'Participant registered for an event.',
        );

        // Tell the student right away that the application was saved and is
        // waiting for review. Without it the notifications page stays empty
        // until the organization decides, which can take days. Only the
        // student is notified here (the organization is not).
        PlatformNotification::send(
            $user,
            'registration_submitted',
            "Your registration for \"{$event->title}\" was received and is waiting for the organization to review it.",
            PlatformNotification::context($event),
        );

        $registration->load(['event', 'team']);

        return $this->success(
            new EventRegistrationResource($registration),
            'Registration submitted. Waiting for the organization to review it.',
            201
        );
    }

    /**
     * DELETE /api/v1/events/{event}/register
     * Cancels an active registration. The row is kept (status=cancelled),
     * not deleted — allows re-registering later via the same updateOrCreate.
     */
    public function cancel(Event $event): JsonResponse
    {
        $user = $this->student();

        if (! $user) {
            return $this->notStudent();
        }

        // Once registration has closed nobody can withdraw any more.
        if ($event->registrationStatus() === Event::REGISTRATION_CLOSED) {
            return $this->error('Registration is closed, so you can no longer withdraw.', 422);
        }

        $registration = EventRegistration::where('event_id', $event->id)
            ->where('user_id', $user->id)
            ->first();

        if (! $registration || ! $registration->isActive()) {
            return $this->error('You have no active registration for this event.', 422);
        }

        // Team registrations: keep the roster in sync with the registration.
        $membership = null;
        $soloLeaderClosingTeam = false;

        if ($registration->team_id) {
            $membership = TeamMember::where('team_id', $registration->team_id)
                ->where('user_id', $user->id)
                ->whereIn('status', [TeamMember::STATUS_PENDING, TeamMember::STATUS_APPROVED])
                ->first();

            $team = Team::whereKey($registration->team_id)->first();

            // While the organization reviews the team, the roster is frozen.
            if ($membership && $team?->isSubmitted()) {
                return $this->error(
                    'Your team is under review. You cannot leave until the organization responds.',
                    422
                );
            }

            // A leader can't just walk away if other approved members are
            // counting on them — they must hand the team over first.
            // A leader who is the ONLY approved member has nobody to
            // transfer to: they can cancel, and the team is closed in the
            // same step (pending invitations and join requests cleaned up).
            if ($membership && $membership->isLeader()) {
                $hasOtherApprovedMembers = $team
                    && $team->approvedMembers()->where('user_id', '!=', $user->id)->exists();

                if ($hasOtherApprovedMembers) {
                    return $this->error(
                        'You are the leader of your team and cannot cancel your registration. Transfer the leadership first.',
                        422
                    );
                }

                $soloLeaderClosingTeam = true;
            }
        }

        // Who must hear about this (decided before the rows change):
        // - an individual cancelling: the organization;
        // - an accepted member leaving a team: the leader, and the
        //   organization too when the team had been approved;
        // - someone withdrawing a pending join request: nobody;
        // - a solo leader closing the team: the organization only when
        //   the team had been approved (roster changes).
        $leftTeam = $membership && $membership->status === TeamMember::STATUS_APPROVED
            ? Team::find($registration->team_id)
            : null;
        $teamWasApproved = $leftTeam?->isApproved() ?? false;
        $wasConfirmed = $registration->isConfirmed();

        DB::transaction(function () use (
            $registration,
            $membership,
            $wasConfirmed,
            $soloLeaderClosingTeam
        ) {
            $registration->update(['status' => EventRegistration::STATUS_CANCELLED]);

            $membership?->update([
                'status' => TeamMember::STATUS_LEFT,
                'responded_at' => now(),
            ]);

            if ($soloLeaderClosingTeam) {
                // Close the team and clean up anything waiting on it.
                $team = Team::whereKey($registration->team_id)->lockForUpdate()->first();

                if ($team) {
                    $team->update([
                        'status' => Team::STATUS_CLOSED,
                        'is_recruiting' => false,
                    ]);

                    // Pending invitations can no longer be accepted.
                    $team->pendingInvitations()->update([
                        'status' => TeamInvitation::STATUS_CANCELLED,
                        'responded_at' => now(),
                    ]);

                    // Pending join requests are declined, and their pending
                    // event registrations (if any) are cancelled too — same
                    // as when the organization rejects a whole team.
                    $waiting = $team->pendingRequests()->pluck('user_id');

                    $team->pendingRequests()->update([
                        'status' => TeamMember::STATUS_REJECTED,
                        'responded_at' => now(),
                    ]);

                    if ($waiting->isNotEmpty()) {
                        EventRegistration::where('team_id', $team->id)
                            ->whereIn('user_id', $waiting)
                            ->where('status', EventRegistration::STATUS_PENDING)
                            ->update(['status' => EventRegistration::STATUS_CANCELLED]);
                    }
                }
            } elseif ($membership && $wasConfirmed) {
                // A member leaving an APPROVED team does not undo the approval:
                // the team stays approved, the members who stay keep their
                // confirmed registrations, and the seat the leaver held stays
                // reserved for the team until registration closes.
                $team = Team::whereKey($registration->team_id)->lockForUpdate()->first();

                if ($team && $team->isApproved()) {
                    $team->increment('reserved_seats');
                }
            }
        });

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: 'Cancelled Registration',
            location: AuditLog::LOCATION_EVENTS,
            actor: $user,
            target: $event,
            details: 'Participant cancelled their registration for an event.',
        );

        if ($registration->team_id === null) {
            PlatformNotification::send(
                $event->organization,
                'registration_cancelled',
                "{$user->name} cancelled their registration for \"{$event->title}\".",
                PlatformNotification::context($event) + ['student_name' => $user->name],
            );
        } elseif ($soloLeaderClosingTeam) {
            // The leader was the only approved member: the team is closed.
            // Notify the organization only when the team had been approved
            // (its cancellation changes the confirmed roster).
            if ($teamWasApproved && $leftTeam) {
                PlatformNotification::send(
                    $event->organization,
                    'registration_cancelled',
                    "{$user->name} (team leader) cancelled their registration for \"{$event->title}\". The team \"{$leftTeam->name}\" is now closed.",
                    PlatformNotification::context($event, $leftTeam) + ['student_name' => $user->name],
                );
            }
        } elseif ($leftTeam) {
            $data = PlatformNotification::context($event, $leftTeam) + ['student_name' => $user->name];
            $message = "{$user->name} left the team \"{$leftTeam->name}\" in \"{$event->title}\".";

            PlatformNotification::send(User::find($leftTeam->created_by), 'team_member_left', $message, $data);

            if ($teamWasApproved) {
                PlatformNotification::send(
                    $event->organization,
                    'team_member_left',
                    $message . ' The team stays approved and its leader can add a replacement.',
                    $data,
                );

                // Under the minimum: the leader must add someone before
                // registration closes. Said once, when the team drops.
                $leftTeam->refresh();

                if ($leftTeam->isBelowMinimum()
                    && ! $leftTeam->isBelowMinimum($leftTeam->approvedMembersCount() + 1)) {
                    PlatformNotification::send(
                        User::find($leftTeam->created_by),
                        'team_below_minimum',
                        "Your team \"{$leftTeam->name}\" is under the minimum size. Add a member before registration closes or the team will be cancelled.",
                        $data + ['min_team_size' => $event->competition?->min_team_size],
                    );
                }
            }
        }

        return $this->success(null, 'Registration cancelled successfully');
    }

    /**
     * GET /api/v1/my/registrations
     * GET /api/v1/my/registrations?status=confirmed
     * The current user's own registrations — "My Opportunities" page.
     */
    public function myRegistrations(Request $request): JsonResponse
    {
        $user = $this->student();

        if (! $user) {
            return $this->notStudent();
        }

        // A deleted event takes its registrations out of the list.
        $query = EventRegistration::where('user_id', $user->id)
            ->whereHas('event')
            ->with(['event.organization', 'team']);

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $registrations = $query->latest()->paginate(15);

        $registrations->through(fn (EventRegistration $r) => new EventRegistrationResource($r));

        return $this->successWithPagination($registrations, 'Your registrations retrieved');
    }

    private function notStudent(): JsonResponse
    {
        return $this->error('Only student accounts can register for events.', 403);
    }
}