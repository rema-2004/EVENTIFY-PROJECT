<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Team\InviteMemberRequest;
use App\Http\Resources\TeamInvitationResource;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Team;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Models\User;
use App\Notifications\PlatformNotification;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class TeamInvitationController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/v1/teams/{team}/candidates?name=sara  or  ?email=sara@x.com   (leader only)
     *
     * Finds students the leader can invite. Names are not unique, so a
     * name search returns a short list to pick from (with major and city
     * to tell people apart); an email matches exactly.
     */
    public function candidates(Request $request, Team $team): JsonResponse
    {
        if ($error = $this->ensureLeaderOfOpenTeam($team)) {
            return $error;
        }

        $name = trim((string) $request->query('name', ''));
        $email = trim((string) $request->query('email', ''));

        if ($email === '' && mb_strlen($name) < 2) {
            return $this->validationError(['name' => ['Type at least 2 letters of the name, or the full email.']]);
        }

        $query = User::query()
            ->where('role', User::ROLE_USER)
            ->where('status', User::STATUS_ACTIVE)
            ->whereNull('deletion_scheduled_at')
            ->where('id', '!=', $team->created_by)
            ->whereNotIn('id', $team->members()
                ->whereIn('status', [TeamMember::STATUS_PENDING, TeamMember::STATUS_APPROVED])
                ->select('user_id'))
            ->whereNotIn('id', $team->pendingInvitations()->select('invited_user_id'));

        if ($email !== '') {
            $query->where('email', $email);
        } else {
            $query->where('name', 'like', '%' . addcslashes($name, '%_\\') . '%');
        }

        $students = $query->orderBy('name')->limit(10)->get()->map(fn (User $user) => [
            'id' => $user->id,
            'name' => $user->name,
            'major' => $user->major,
            'city' => $user->city,
            'avatar' => $user->avatar ? Storage::disk('public')->url($user->avatar) : null,
        ]);

        return $this->success($students, 'Students retrieved');
    }

    /**
     * GET /api/v1/teams/{team}/invitations   (leader only)
     */
    public function index(Team $team): JsonResponse
    {
        if (! $team->isLedBy(Auth::id())) {
            return $this->error('Only the team leader can view the invitations.', 403);
        }

        $invitations = $team->invitations()->with(['invitee', 'inviter'])->latest()->get();

        return $this->success(TeamInvitationResource::collection($invitations), 'Invitations retrieved');
    }

    /**
     * POST /api/v1/teams/{team}/invitations   (leader only)
     * Body: { "user_id": 12 }  or  { "email": "sara@example.com" }
     */
    public function store(InviteMemberRequest $request, Team $team): JsonResponse
    {
        if ($error = $this->ensureLeaderOfOpenTeam($team)) {
            return $error;
        }

        $event = $team->event;

        $invitee = User::query()
            ->where('role', User::ROLE_USER)
            ->where('status', User::STATUS_ACTIVE)
            ->whereNull('deletion_scheduled_at')
            ->when($request->filled('user_id'), fn ($q) => $q->whereKey((int) $request->input('user_id')))
            ->when(! $request->filled('user_id'), fn ($q) => $q->where('email', $request->input('email')))
            ->first();

        // The same answer for "no such account" and "not available", so
        // the form cannot be used to find out who is registered.
        if (! $invitee) {
            return $this->error('No available student was found.', 404);
        }

        if ($invitee->id === $team->created_by) {
            return $this->error('You are already the leader of this team.', 422);
        }

        if (EventRegistration::isBlockedFromEvent($event->id, $invitee->id)) {
            return $this->error('This student can no longer apply to this event.', 422);
        }

        if ($team->hasMember($invitee)) {
            return $this->error('This student already has a pending request or membership in the team.', 422);
        }

        $hasActiveRegistration = EventRegistration::where('event_id', $event->id)
            ->where('user_id', $invitee->id)
            ->whereIn('status', [EventRegistration::STATUS_PENDING, EventRegistration::STATUS_CONFIRMED])
            ->exists();

        if ($hasActiveRegistration) {
            return $this->error('This student is already registered for this event.', 422);
        }

        $invitation = DB::transaction(function () use ($team, $invitee, $event) {
            $locked = Team::whereKey($team->id)->lockForUpdate()->first();

            if ($locked->pendingInvitations()->where('invited_user_id', $invitee->id)->exists()) {
                abort(response()->json(['success' => false, 'message' => 'This student was already invited.'], 422));
            }

            if ($locked->seatsTakenOrPromised() >= $locked->max_members) {
                abort(response()->json([
                    'success' => false,
                    'message' => 'No room: members and pending invitations already fill the team.',
                ], 422));
            }

            if ($locked->isApproved() && $locked->reserved_seats <= 0 && $event->isFull()) {
                abort(response()->json(['success' => false, 'message' => 'This event is full.'], 422));
            }

            return TeamInvitation::create([
                'team_id' => $locked->id,
                'invited_user_id' => $invitee->id,
                'invited_by' => Auth::id(),
                'status' => TeamInvitation::STATUS_PENDING,
            ]);
        });

        PlatformNotification::send(
            $invitee,
            'team_invitation',
            Auth::user()->name . " invited you to join the team \"{$team->name}\" for \"{$event->title}\".",
            PlatformNotification::context($event, $team) + ['invitation_id' => $invitation->id, 'leader_name' => Auth::user()->name],
        );

        return $this->success(
            new TeamInvitationResource($invitation->load(['invitee', 'inviter'])),
            'Invitation sent.',
            201
        );
    }

    /**
     * DELETE /api/v1/teams/{team}/invitations/{invitation}   (leader only)
     * Cancels a pending invitation and frees its seat.
     */
    public function cancel(Team $team, TeamInvitation $invitation): JsonResponse
    {
        if (! $team->isLedBy(Auth::id())) {
            return $this->error('Only the team leader can cancel invitations.', 403);
        }

        if ($invitation->team_id !== $team->id) {
            return $this->error('Invitation not found.', 404);
        }

        if (! $invitation->isPending()) {
            return $this->error('This invitation was already answered.', 422);
        }

        $invitation->update(['status' => TeamInvitation::STATUS_CANCELLED, 'responded_at' => now()]);

        $event = $team->event;

        PlatformNotification::send(
            $invitation->invitee,
            'team_invitation_cancelled',
            Auth::user()->name . " cancelled the invitation to join the team \"{$team->name}\"" . ($event ? " for \"{$event->title}\"." : '.'),
            PlatformNotification::context($event, $team) + ['invitation_id' => $invitation->id, 'leader_name' => Auth::user()->name],
        );

        return $this->success(null, 'Invitation cancelled.');
    }

    /**
     * GET /api/v1/my/invitations
     * The student's pending invitations, newest first.
     */
    public function mine(): JsonResponse
    {
        $invitations = TeamInvitation::where('invited_user_id', Auth::id())
            ->where('status', TeamInvitation::STATUS_PENDING)
            ->whereHas('team.event')
            ->with(['team.event', 'inviter'])
            ->latest()
            ->get();

        return $this->success(TeamInvitationResource::collection($invitations), 'Invitations retrieved');
    }

    /**
     * POST /api/v1/invitations/{invitation}/accept
     * The student joins the team straight away: the leader already chose them.
     */
    public function accept(TeamInvitation $invitation): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        if ($invitation->invited_user_id !== $user->id) {
            return $this->error('Invitation not found.', 404);
        }

        $team = $invitation->team;
        $event = $team?->event;

        if (! $event || ! $event->isPublished() || ! $event->isCompetition()) {
            return $this->error('Invitation not found.', 404);
        }

        if ($message = $event->registrationBlockedMessage()) {
            return $this->error($message, 422);
        }

        if (EventRegistration::isBlockedFromEvent($event->id, $user->id)) {
            return $this->error('Your registration was rejected and you can no longer apply to this event.', 422);
        }

        $hasActiveRegistration = EventRegistration::where('event_id', $event->id)
            ->where('user_id', $user->id)
            ->whereIn('status', [EventRegistration::STATUS_PENDING, EventRegistration::STATUS_CONFIRMED])
            ->exists();

        if ($hasActiveRegistration) {
            return $this->error('You are already registered for this event. Cancel your registration first to join this team.', 422);
        }

        $joinedApprovedTeam = false;

        DB::transaction(function () use ($invitation, $team, $event, $user, &$joinedApprovedTeam) {
            $lockedInvitation = TeamInvitation::whereKey($invitation->id)->lockForUpdate()->first();

            if (! $lockedInvitation->isPending()) {
                abort(response()->json([
                    'success' => false,
                    'message' => 'This invitation was already handled.',
                ], 422));
            }

            $locked = Team::whereKey($team->id)->lockForUpdate()->first();

            if (! $locked->isOpen() || ! ($locked->isApproved() || $locked->isEditable())) {
                abort(response()->json(['success' => false, 'message' => 'This team is no longer taking members.'], 422));
            }

            if ($locked->isFull()) {
                abort(response()->json(['success' => false, 'message' => 'The team is already full.'], 422));
            }

            // Same seat rules as an approved join request.
            if ($locked->isApproved()) {
                $lockedEvent = Event::whereKey($event->id)->lockForUpdate()->first();

                if ($locked->reserved_seats > 0) {
                    $locked->decrement('reserved_seats');
                } elseif ($lockedEvent->isFull()) {
                    abort(response()->json(['success' => false, 'message' => 'This event is full.'], 422));
                }

                $joinedApprovedTeam = true;
            }

            TeamMember::updateOrCreate(
                ['team_id' => $locked->id, 'user_id' => $user->id],
                [
                    'role' => TeamMember::ROLE_MEMBER,
                    'status' => TeamMember::STATUS_APPROVED,
                    'requested_at' => now(),
                    'responded_at' => now(),
                ]
            );

            EventRegistration::updateOrCreate(
                ['event_id' => $event->id, 'user_id' => $user->id],
                [
                    'team_id' => $locked->id,
                    // Before the organization approves the team the
                    // registration stays pending, like any other member.
                    'status' => $joinedApprovedTeam ? EventRegistration::STATUS_CONFIRMED : EventRegistration::STATUS_PENDING,
                    'rejection_reason' => null,
                    'registered_at' => now(),
                    'reviewed_at' => $joinedApprovedTeam ? now() : null,
                ]
            );

            $lockedInvitation->update(['status' => TeamInvitation::STATUS_ACCEPTED, 'responded_at' => now()]);

            if ($locked->isFull() && $locked->is_recruiting) {
                $locked->update(['is_recruiting' => false]);
            }
        });

        // Cancel the student's other pending invitations for this event so
        // they stop holding seats in other teams — a student can only be in
        // one team per event.
        TeamInvitation::cancelPendingForEvent($user, $event->id);

        PlatformNotification::send(
            User::find($team->created_by),
            'team_invitation_accepted',
            "{$user->name} accepted your invitation and joined the team \"{$team->name}\".",
            PlatformNotification::context($event, $team) + ['student_name' => $user->name],
        );

        if ($joinedApprovedTeam) {
            $event->loadMissing('organization');

            PlatformNotification::send(
                $event->organization,
                'team_member_joined',
                "{$user->name} joined the team \"{$team->name}\" in \"{$event->title}\".",
                PlatformNotification::context($event, $team) + ['student_name' => $user->name],
            );
        }

        return $this->success(
            ['team' => ['id' => $team->id, 'name' => $team->name], 'event' => ['id' => $event->id, 'slug' => $event->slug, 'title' => $event->title]],
            'You joined the team.'
        );
    }

    /**
     * POST /api/v1/invitations/{invitation}/reject
     */
    public function reject(TeamInvitation $invitation): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        if ($invitation->invited_user_id !== $user->id) {
            return $this->error('Invitation not found.', 404);
        }

        if (! $invitation->isPending()) {
            return $this->error('This invitation was already handled.', 422);
        }

        $invitation->update(['status' => TeamInvitation::STATUS_REJECTED, 'responded_at' => now()]);

        $team = $invitation->team;

        PlatformNotification::send(
            User::find($team->created_by),
            'team_invitation_rejected',
            "{$user->name} declined your invitation to the team \"{$team->name}\".",
            PlatformNotification::context($team->event, $team) + ['student_name' => $user->name],
        );

        return $this->success(null, 'Invitation declined.');
    }

    /**
     * The leader may invite while the team is open and either a draft or
     * already approved, and registration is open.
     */
    private function ensureLeaderOfOpenTeam(Team $team): ?JsonResponse
    {
        if (! $team->isLedBy(Auth::id())) {
            return $this->error('Only the team leader can invite students.', 403);
        }

        $event = $team->event;

        if (! $event || ! $event->isPublished() || ! $event->isCompetition()) {
            return $this->error('Team not found.', 404);
        }

        if (! $team->isOpen()) {
            return $this->error('This team is closed.', 422);
        }

        if ($team->isSubmitted()) {
            return $this->error('This team is under review. Wait for the organization to respond.', 422);
        }

        if ($team->isRejected()) {
            return $this->error('This team was rejected and cannot invite students.', 422);
        }

        if ($message = $event->registrationBlockedMessage()) {
            return $this->error($message, 422);
        }

        return null;
    }
}