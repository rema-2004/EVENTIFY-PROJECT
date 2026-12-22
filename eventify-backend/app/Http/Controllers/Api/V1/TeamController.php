<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Team\SetRecruitingRequest;
use App\Http\Requests\Team\StoreTeamRequest;
use App\Http\Requests\Team\TransferLeadershipRequest;
use App\Http\Requests\Team\VacancyRequest;
use App\Http\Resources\TeamResource;
use App\Models\AuditLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Skill;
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
use Illuminate\Support\Str;


class TeamController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/v1/events/{event}/teams
     * GET /api/v1/events/{event}/teams?search=neuro&skill=python
     *
     * "Available Teams" browse page — only teams that are open AND
     * marked as recruiting ("Looking for Members" toggle). This holds for
     * approved teams too: they show up only when their leader switched
     * the toggle on.
     */
    public function index(Request $request, Event $event): JsonResponse
    {
        if ($error = $this->ensureCompetitionIsAvailable($event)) {
            return $error;
        }

        $query = Team::where('event_id', $event->id)
            ->recruiting()
            ->withCount('approvedMembers')
            ->with(['leader', 'skills']);

        // Approved teams are listed while they still have room. When the
        // event has no free seat left, only the ones holding a reserved
        // seat can still take a member.
        if ($event->capacity !== null && $event->freeSeats() <= 0) {
            $query->where(function ($q) {
                $q->where('submission_status', Team::SUBMISSION_DRAFT)
                    ->orWhere('reserved_seats', '>', 0);
            });
        }

        if ($search = $request->query('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
            });
        }

        if ($skill = $request->query('skill')) {
            $query->whereHas('skills', fn ($q) => $q->where('slug', Str::slug($skill)));
        }

        $teams = $query->latest()->paginate(15);

        $teams->through(fn (Team $team) => new TeamResource($team));

        return $this->successWithPagination($teams, 'Teams retrieved');
    }

    /**
     * POST /api/v1/events/{event}/teams
     *
     * Creates a team and registers the creator as its leader — all in one
     * transaction: team + leader membership + event registration.
     */
    public function store(StoreTeamRequest $request, Event $event): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        if ($error = $this->ensureCompetitionIsAvailable($event)) {
            return $error;
        }

        if ($message = $event->registrationBlockedMessage()) {
            return $this->error($message, 422);
        }

        if ($event->isFull()) {
            return $this->error('This event is full.', 422);
        }

        $validated = $request->validated();

        // A person the organization rejected from this event (alone or in
        // a rejected team) can never register again, in any way.
        if (EventRegistration::isBlockedFromEvent($event->id, $user->id)) {
            return $this->error('Your registration was rejected and you can no longer apply to this event.', 422);
        }

        // Creating a team registers the leader for the event, so they must
        // not already hold an active registration (solo or in another team).
        $hasActiveRegistration = EventRegistration::where('event_id', $event->id)
            ->where('user_id', $user->id)
            ->whereIn('status', [EventRegistration::STATUS_PENDING, EventRegistration::STATUS_CONFIRMED])
            ->exists();

        if ($hasActiveRegistration) {
            return $this->error(
                'You are already registered for this event. Cancel your registration first to create a team.',
                422
            );
        }

        // The team capacity must respect the limits the organization set.
        $competition = $event->competition;

        if ($competition && ! $competition->allowsTeamSize((int) $validated['max_members'])) {
            return $this->validationError(
                ['max_members' => [$this->teamSizeMessage($competition)]]
            );
        }

        // Explicit check instead of letting the unique(event_id, name)
        // constraint throw a raw QueryException (500) at the user.
        $nameTaken = Team::where('event_id', $event->id)
            ->where('name', $validated['name'])
            ->exists();

        if ($nameTaken) {
            return $this->validationError(
                ['name' => ['A team with this name already exists in this competition.']]
            );
        }

        $team = DB::transaction(function () use ($validated, $event, $user) {
            $team = Team::create([
                'event_id' => $event->id,
                'created_by' => $user->id,
                'name' => $validated['name'],
                'description' => $validated['description'] ?? null,
                'max_members' => $validated['max_members'],
                'is_recruiting' => $validated['is_recruiting'] ?? true,
                'status' => Team::STATUS_OPEN,
                'submission_status' => Team::SUBMISSION_DRAFT,
            ]);

            // The leader is approved from the start — they don't need to
            // approve joining their own team. (requested_at stays null.)
            TeamMember::create([
                'team_id' => $team->id,
                'user_id' => $user->id,
                'role' => TeamMember::ROLE_LEADER,
                'status' => TeamMember::STATUS_APPROVED,
                'responded_at' => now(),
            ]);

            // updateOrCreate: reuses the row if the user previously
            // cancelled; registered_at set explicitly (booted() only
            // covers INSERT, not this UPDATE path).
            EventRegistration::updateOrCreate(
                ['event_id' => $event->id, 'user_id' => $user->id],
                [
                    'team_id' => $team->id,
                    // Pending until the organization approves the whole team.
                    'status' => EventRegistration::STATUS_PENDING,
                    'registered_at' => now(),
                ]
            );

            if (! empty($validated['skills'])) {
                $team->skills()->sync($this->resolveSkillIds($validated['skills']));
            }

            return $team;
        });

        // Creating a team registers the leader, so cancel their pending
        // invitations from other teams of the same event.
        TeamInvitation::cancelPendingForEvent($user, $event->id, 'created a team');

        $team->loadCount('approvedMembers');
        $team->load(['leader', 'skills', 'approvedMembers.user']);

        return $this->success(new TeamResource($team), 'Team created successfully', 201);
    }

    /**
     * POST /api/v1/teams/{team}/submit   (leader only)
     *
     * Sends the finished team to the organization for review. After this
     * the roster is locked until the organization answers.
     */
    public function submit(Team $team): JsonResponse
    {
        if (! $team->isLedBy(Auth::id())) {
            return $this->error('Only the team leader can submit the team.', 403);
        }

        $event = $team->event;

        if (! $event || ! $event->isPublished() || ! $event->isCompetition()) {
            return $this->error('Team not found.', 404);
        }

        if ($message = $event->registrationBlockedMessage()) {
            return $this->error($message, 422);
        }

        if (! $team->isEditable()) {
            return $this->error(
                match (true) {
                    $team->isApproved() => 'This team is already approved.',
                    $team->isRejected() => 'This team was rejected and cannot be submitted again.',
                    default => 'This team was already submitted and is waiting for the organization.',
                },
                422
            );
        }

        if ($team->pendingRequests()->exists()) {
            return $this->error('Respond to all pending join requests before submitting the team.', 422);
        }

        if ($team->pendingInvitations()->exists()) {
            return $this->error('Wait for the invited students to answer, or cancel the pending invitations, before submitting the team.', 422);
        }

        $minimum = $event->competition?->min_team_size ?? 1;

        if ($team->approvedMembersCount() < $minimum) {
            return $this->error("Your team needs at least {$minimum} approved members before it can be submitted.", 422);
        }

        DB::transaction(function () use ($team) {
            $locked = Team::whereKey($team->id)->lockForUpdate()->first();

            if (! $locked->isEditable()) {
                abort(response()->json([
                    'success' => false,
                    'message' => 'This team was already submitted.',
                ], 422));
            }

            $locked->update([
                'submission_status' => Team::SUBMISSION_SUBMITTED,
                'submitted_at' => now(),
                'reviewed_at' => null,
                'rejection_reason' => null,
                'is_recruiting' => false,
            ]);
        });

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: 'Submitted Team',
            location: AuditLog::LOCATION_EVENTS,
            actor: Auth::user(),
            target: $event,
            details: "The team \"{$team->name}\" was submitted for review.",
            // The dashboard activity shows the team name from here.
            metadata: ['team_id' => $team->id, 'team_name' => $team->name],
        );

        PlatformNotification::send(
            $event->organization,
            'team_submitted',
            "The team \"{$team->name}\" was submitted for \"{$event->title}\" and is waiting for your review.",
            PlatformNotification::context($event, $team) + ['leader_name' => Auth::user()->name],
        );

        $team->refresh()->loadCount('approvedMembers');
        $team->load(['leader', 'skills', 'approvedMembers.user']);

        return $this->success(new TeamResource($team), 'Team submitted to the organization.');
    }

    /**
     * PATCH /api/v1/teams/{team}/recruiting   (leader only)
     * Body: { "is_recruiting": true | false }
     *
     * The leader decides whether the team looks for more members. It
     * works for a draft team and for an approved one: an approved team is
     * listed (and takes join requests) only while this is on.
     */
    public function setRecruiting(SetRecruitingRequest $request, Team $team): JsonResponse
    {
        $wants = $request->boolean('is_recruiting');

        if ($error = $this->ensureRecruitingCanChange($team, $wants)) {
            return $error;
        }

        // Stopping the search also takes the vacancy down.
        $team->update($wants
            ? ['is_recruiting' => true]
            : ['is_recruiting' => false, 'vacancy_role' => null, 'vacancy_skills' => null, 'vacancy_description' => null]);

        $team->refresh()->loadCount('approvedMembers');
        $team->load(['leader', 'skills', 'approvedMembers.user']);

        return $this->success(
            new TeamResource($team),
            $wants ? 'The team is now looking for members.' : 'The team is no longer looking for members.'
        );
    }

    /**
     * PUT /api/v1/teams/{team}/vacancy   (leader only)
     * Body: { "role": "Backend developer", "skills": ["Laravel"], "description": "..." }
     *
     * Publishes the team's one vacancy (replacing the previous one) and
     * turns "looking for members" on.
     */
    public function setVacancy(VacancyRequest $request, Team $team): JsonResponse
    {
        if ($error = $this->ensureRecruitingCanChange($team, true)) {
            return $error;
        }

        $data = $request->validated();

        $skills = collect($data['skills'] ?? [])
            ->map(fn ($name) => trim((string) $name))
            ->filter()
            ->unique(fn ($name) => Str::slug($name))
            ->values()
            ->all();

        $team->update([
            'is_recruiting' => true,
            'vacancy_role' => $data['role'],
            'vacancy_skills' => $skills ?: null,
            'vacancy_description' => $data['description'] ?? null,
        ]);

        $team->refresh()->loadCount('approvedMembers');
        $team->load(['leader', 'skills', 'approvedMembers.user']);

        return $this->success(new TeamResource($team), 'The vacancy is published.');
    }

    /**
     * DELETE /api/v1/teams/{team}/vacancy   (leader only)
     * Takes the vacancy down and stops looking for members.
     */
    public function clearVacancy(Team $team): JsonResponse
    {
        if ($error = $this->ensureRecruitingCanChange($team, false)) {
            return $error;
        }

        $team->update(['is_recruiting' => false, 'vacancy_role' => null, 'vacancy_skills' => null, 'vacancy_description' => null]);

        $team->refresh()->loadCount('approvedMembers');
        $team->load(['leader', 'skills', 'approvedMembers.user']);

        return $this->success(new TeamResource($team), 'The vacancy was removed.');
    }

    /**
     * Shared checks for the leader switching the search for members on or
     * off (toggle and vacancy). Returns an error response, or null.
     */
    private function ensureRecruitingCanChange(Team $team, bool $turningOn): ?JsonResponse
    {
        if (! $team->isLedBy(Auth::id())) {
            return $this->error('Only the team leader can change this.', 403);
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
            return $this->error('This team was rejected and cannot look for members.', 422);
        }

        if ($turningOn) {
            if ($team->seatsTakenOrPromised() >= $team->max_members) {
                return $this->error('The team is already full.', 422);
            }

            if ($message = $event->registrationBlockedMessage()) {
                return $this->error($message, 422);
            }
        }

        return null;
    }

    /**
     * PATCH /api/v1/teams/{team}/leader   (leader only)
     * Body: { "user_id": 12 }
     *
     * Hands the leadership to another approved member of the team.
     */
    public function transferLeadership(TransferLeadershipRequest $request, Team $team): JsonResponse
    {
        if (! $team->isLedBy(Auth::id())) {
            return $this->error('Only the team leader can transfer the leadership.', 403);
        }

        $newLeaderId = (int) $request->validated()['user_id'];

        if ($newLeaderId === Auth::id()) {
            return $this->error('You are already the leader of this team.', 422);
        }

        DB::transaction(function () use ($team, $newLeaderId) {
            $locked = Team::whereKey($team->id)->lockForUpdate()->first();

            $target = TeamMember::where('team_id', $locked->id)
                ->where('user_id', $newLeaderId)
                ->where('status', TeamMember::STATUS_APPROVED)
                ->lockForUpdate()
                ->first();

            if (! $target) {
                abort(response()->json([
                    'success' => false,
                    'message' => 'The new leader must be an approved member of this team.',
                ], 422));
            }

            TeamMember::where('team_id', $locked->id)
                ->where('user_id', $locked->created_by)
                ->update(['role' => TeamMember::ROLE_MEMBER]);

            $target->update(['role' => TeamMember::ROLE_LEADER]);

            $locked->update(['created_by' => $newLeaderId]);
        });

        PlatformNotification::send(
            User::find($newLeaderId),
            'team_leader_changed',
            "You are now the leader of the team \"{$team->name}\".",
            PlatformNotification::context($team->event, $team) + ['event_id' => $team->event_id],
        );

        $team->refresh()->loadCount('approvedMembers');
        $team->load(['leader', 'skills', 'approvedMembers.user']);

        return $this->success(new TeamResource($team), 'Leadership transferred.');
    }

    /**
     * GET /api/v1/teams/{team}
     */
    public function show(Team $team): JsonResponse
    {
        // Teams of unpublished events stay invisible.
        if (! $team->event || ! $team->event->isPublished()) {
            return $this->error('Team not found.', 404);
        }

        $team->loadCount('approvedMembers');
        $team->load(['leader', 'skills', 'approvedMembers.user']);

        return $this->success(new TeamResource($team));
    }

    /**
     * Teams only exist for published competition events.
     * Returns an error response if the event doesn't qualify, else null.
     */
    private function ensureCompetitionIsAvailable(Event $event): ?JsonResponse
    {
        if (! $event->isPublished()) {
            return $this->error('Event not found.', 404);
        }

        if (! $event->isCompetition()) {
            return $this->error('Teams are only available for competitions.', 422);
        }

        if ($event->competition && ! $event->competition->allowsTeams()) {
            return $this->error('This competition is for individual participants only.', 422);
        }

        return null;
    }

    private function teamSizeMessage(\App\Models\Competition $competition): string
    {
        $min = $competition->min_team_size;
        $max = $competition->max_team_size;

        return match (true) {
            $min !== null && $max !== null => "Team size must be between {$min} and {$max} members.",
            $min !== null => "Team size must be at least {$min} members.",
            default => "Team size must be at most {$max} members.",
        };
    }

    /**
     * Turns free-form skill names into skill IDs, creating any new ones
     * in the catalog on demand. Normalized by slug so "Python", "python"
     * and " PYTHON " all map to the same skill.
     *
     * @param  array<int, string>  $names
     * @return array<int, int>
     */
    private function resolveSkillIds(array $names): array
    {
        return collect($names)
            ->map(fn (string $name) => trim($name))
            ->filter()
            ->unique(fn (string $name) => Str::slug($name))
            ->map(fn (string $name) => Skill::firstOrCreate(
                ['slug' => Str::slug($name)],
                ['name' => $name]
            )->id)
            ->values()
            ->all();
    }
}