<?php

namespace Tests\Feature;

use App\Models\Competition;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Team;
use App\Models\TeamMember;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TeamApprovalTest extends TestCase
{
    use RefreshDatabase;

    // ── Registrations stay pending until the organization decides ─

    public function test_creating_a_team_registers_the_leader_as_pending(): void
    {
        [$org, $event] = $this->competition();
        $leader = User::factory()->create();

        Sanctum::actingAs($leader);

        $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => 'Alpha', 'max_members' => 4])
            ->assertStatus(201)
            ->assertJsonPath('data.submission_status', 'draft');

        $this->assertSame(
            EventRegistration::STATUS_PENDING,
            EventRegistration::where('user_id', $leader->id)->value('status')
        );
    }

    public function test_the_leader_approving_a_member_does_not_confirm_their_registration(): void
    {
        [, $event] = $this->competition();
        [$leader, $member, $team] = $this->teamWithMember($event);

        $this->assertSame(
            EventRegistration::STATUS_PENDING,
            EventRegistration::where('user_id', $member->id)->value('status')
        );
        $this->assertSame(
            TeamMember::STATUS_APPROVED,
            TeamMember::where('user_id', $member->id)->value('status')
        );
    }

    // ── Submitting the team ───────────────────────────────────

    public function test_a_team_below_the_minimum_size_cannot_be_submitted(): void
    {
        [, $event] = $this->competition(['min_team_size' => 2, 'max_team_size' => 4]);
        $leader = User::factory()->create();
        $team = $this->createTeam($leader, $event);

        Sanctum::actingAs($leader);

        $this->postJson("/api/v1/teams/{$team['id']}/submit")->assertStatus(422);
    }

    public function test_a_team_with_pending_join_requests_cannot_be_submitted(): void
    {
        [, $event] = $this->competition();
        [$leader, , $team] = $this->teamWithMember($event);

        Sanctum::actingAs(User::factory()->create());
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);

        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/submit")
            ->assertStatus(422)
            ->assertJsonPath('message', 'Respond to all pending join requests before submitting the team.');
    }

    public function test_only_the_leader_can_submit_the_team(): void
    {
        [, $event] = $this->competition();
        [, $member, $team] = $this->teamWithMember($event);

        Sanctum::actingAs($member);

        $this->postJson("/api/v1/teams/{$team->id}/submit")->assertStatus(403);
    }

    public function test_submitting_locks_the_team_and_notifies_the_organization(): void
    {
        [$org, $event] = $this->competition();
        [$leader, , $team] = $this->teamWithMember($event);

        Sanctum::actingAs($leader);

        $this->postJson("/api/v1/teams/{$team->id}/submit")
            ->assertOk()
            ->assertJsonPath('data.submission_status', 'submitted');

        // Second submit is refused.
        $this->postJson("/api/v1/teams/{$team->id}/submit")->assertStatus(422);

        // The organization was told.
        $this->assertSame('team_submitted', $org->notifications()->first()->data['kind']);

        // New members cannot join a submitted team.
        Sanctum::actingAs(User::factory()->create());
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(422);
    }

    public function test_a_member_cannot_leave_while_the_team_is_under_review(): void
    {
        [, $event] = $this->competition();
        [$leader, $member, $team] = $this->teamWithMember($event);
        $this->submit($leader, $team);

        Sanctum::actingAs($member);

        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertStatus(422);
    }

    // ── Organization reviews the whole team ───────────────────

    public function test_the_organization_sees_only_submitted_teams(): void
    {
        [$org, $event] = $this->competition();
        [$leader, , $submitted] = $this->teamWithMember($event);
        $this->submit($leader, $submitted);

        // A second team that stays a draft.
        $this->createTeam(User::factory()->create(), $event, 'Draft team');

        Sanctum::actingAs($org, ['*'], 'organization');

        $response = $this->getJson("/api/v1/org/events/{$event->slug}/teams")->assertOk();

        $this->assertCount(1, $response->json('data'));
        $this->assertSame($submitted->id, $response->json('data.0.id'));
        $this->assertCount(2, $response->json('data.0.members'));
    }

    public function test_approving_a_team_confirms_every_member_and_notifies_each_one(): void
    {
        [$org, $event] = $this->competition();
        [$leader, $member, $team] = $this->teamWithMember($event);
        $this->submit($leader, $team);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")
            ->assertOk()
            ->assertJsonPath('data.submission_status', 'approved');

        foreach ([$leader, $member] as $user) {
            $this->assertSame(
                EventRegistration::STATUS_CONFIRMED,
                EventRegistration::where('user_id', $user->id)->value('status')
            );
            $this->assertSame(1, $this->ofKind($user, 'team_approved')->count());
        }

        // Deciding twice is refused.
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")->assertStatus(422);
    }

    public function test_rejecting_a_team_is_final_and_needs_no_reason(): void
    {
        [$org, $event] = $this->competition();
        [$leader, $member, $team] = $this->teamWithMember($event);
        $this->submit($leader, $team);

        Sanctum::actingAs($org, ['*'], 'organization');
        $url = "/api/v1/org/events/{$event->slug}/teams/{$team->id}/reject";

        $this->patchJson($url, [])
            ->assertOk()
            ->assertJsonPath('data.submission_status', 'rejected')
            ->assertJsonPath('data.rejection_reason', null);

        // Everybody in the team is rejected for good, the leader too.
        foreach ([$leader, $member] as $user) {
            $registration = EventRegistration::where('user_id', $user->id)->first();
            $this->assertSame(EventRegistration::STATUS_REJECTED, $registration->status);
            $this->assertTrue($registration->isPermanentlyRejected());
            $this->assertSame(1, $this->ofKind($user, 'team_rejected')->count());
        }

        // The team cannot be submitted again.
        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/submit")->assertStatus(422);
    }

    public function test_a_team_rejection_that_comes_with_a_reason_tells_the_members(): void
    {
        [$org, $event] = $this->competition();
        [$leader, $member, $team] = $this->teamWithMember($event);
        $this->submit($leader, $team);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson(
            "/api/v1/org/events/{$event->slug}/teams/{$team->id}/reject",
            ['reason' => 'Please add a data scientist.']
        )->assertOk()->assertJsonPath('data.rejection_reason', 'Please add a data scientist.');

        $this->assertStringContainsString(
            'Please add a data scientist.',
            $this->ofKind($member, 'team_rejected')->first()->data['message']
        );
    }

    public function test_a_member_of_a_rejected_team_cannot_come_back_in_any_way(): void
    {
        [$org, $event] = $this->competition();
        [$leader, $member, $team] = $this->teamWithMember($event);
        $this->submit($leader, $team);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/reject")->assertOk();

        // Another team already exists to be joined.
        $other = Team::find($this->createTeam(User::factory()->create(), $event, 'Beta')['id']);

        foreach ([$leader, $member] as $user) {
            Sanctum::actingAs($user);

            // As an individual.
            $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(422);
            // By creating a new team (even with another name).
            $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => 'Gamma', 'max_members' => 4])
                ->assertStatus(422);
            // By joining another team.
            $this->postJson("/api/v1/teams/{$other->id}/join")->assertStatus(422);
        }

        $this->assertSame(EventRegistration::STATUS_REJECTED, EventRegistration::where('user_id', $member->id)->value('status'));
    }

    public function test_an_individually_rejected_student_cannot_create_or_join_a_team(): void
    {
        [$org, $event] = $this->competition();
        $student = User::factory()->create();
        EventRegistration::create([
            'event_id' => $event->id, 'user_id' => $student->id,
            'status' => EventRegistration::STATUS_REJECTED, 'rejection_count' => 1,
        ]);
        $team = Team::find($this->createTeam(User::factory()->create(), $event)['id']);

        Sanctum::actingAs($student);

        $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => 'Gamma', 'max_members' => 4])->assertStatus(422);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(422);
    }

    public function test_a_rejected_team_is_not_listed_and_cannot_be_joined(): void
    {
        [$org, $event] = $this->competition();
        [$leader, , $team] = $this->teamWithMember($event);
        $this->submit($leader, $team);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/reject")->assertOk();

        $newcomer = User::factory()->create();
        Sanctum::actingAs($newcomer);

        $this->assertSame([], $this->getJson("/api/v1/events/{$event->slug}/teams")->json('data'));
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(422);
    }

    public function test_pending_join_requests_end_without_a_rejection_when_the_team_is_rejected(): void
    {
        [$org, $event] = $this->competition();
        [$leader, , $team] = $this->teamWithMember($event);
        $this->submit($leader, $team);

        // Someone asked to join while it was waiting (the roster is locked, so
        // the request is made directly).
        $waiting = User::factory()->create();
        TeamMember::create(['team_id' => $team->id, 'user_id' => $waiting->id, 'role' => 'member', 'status' => 'pending']);
        EventRegistration::create([
            'event_id' => $event->id, 'user_id' => $waiting->id, 'team_id' => $team->id,
            'status' => EventRegistration::STATUS_PENDING,
        ]);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/reject")->assertOk();

        $registration = EventRegistration::where('user_id', $waiting->id)->first();
        $this->assertSame(EventRegistration::STATUS_CANCELLED, $registration->status);
        $this->assertFalse($registration->isPermanentlyRejected());
        $this->assertFalse(EventRegistration::isBlockedFromEvent($event->id, $waiting->id));
    }

    public function test_an_approved_team_cannot_be_rejected_afterwards(): void
    {
        [$org, $event] = $this->competition();
        [$leader, , $team] = $this->teamWithMember($event);
        $this->submit($leader, $team);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")->assertOk();
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/reject")->assertStatus(422);
    }

    // ── An approved member leaves ─────────────────────────────

    public function test_when_an_approved_member_leaves_the_team_goes_back_to_its_leader(): void
    {
        [$org, $event] = $this->competition();
        [$leader, $member, $team] = $this->teamWithMember($event);
        $this->submit($leader, $team);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")->assertOk();

        Sanctum::actingAs($member);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        $team->refresh();
        $this->assertSame('draft', $team->submission_status);
        $this->assertTrue($team->is_recruiting);

        // The leader stays confirmed; the leaver is out.
        $this->assertSame(EventRegistration::STATUS_CONFIRMED, EventRegistration::where('user_id', $leader->id)->value('status'));
        $this->assertSame(EventRegistration::STATUS_CANCELLED, EventRegistration::where('user_id', $member->id)->value('status'));

        // The team shows in the available list again and can take a replacement.
        $replacement = User::factory()->create();
        Sanctum::actingAs($replacement);
        $this->assertSame([$team->id], collect($this->getJson("/api/v1/events/{$event->slug}/teams")->json('data'))->pluck('id')->all());
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);

        $request = TeamMember::where('user_id', $replacement->id)->first();
        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => 'approve'])->assertOk();
        $this->postJson("/api/v1/teams/{$team->id}/submit")->assertOk();

        // The organization reviews it again; only the newcomer was waiting.
        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")->assertOk();

        foreach ([$leader, $replacement] as $user) {
            $this->assertSame(EventRegistration::STATUS_CONFIRMED, EventRegistration::where('user_id', $user->id)->value('status'));
        }
    }

    public function test_a_second_rejection_is_final_for_everyone_including_confirmed_members(): void
    {
        [$org, $event] = $this->competition(['min_team_size' => 2, 'max_team_size' => 4]);
        [$leader, $member, $team] = $this->teamWithMember($event);
        $this->submit($leader, $team);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")->assertOk();

        Sanctum::actingAs($member);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        $replacement = User::factory()->create();
        Sanctum::actingAs($replacement);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);
        $request = TeamMember::where('user_id', $replacement->id)->first();
        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => 'approve'])->assertOk();
        $this->postJson("/api/v1/teams/{$team->id}/submit")->assertOk();

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/reject")->assertOk();

        foreach ([$leader, $replacement] as $user) {
            $this->assertTrue(EventRegistration::where('user_id', $user->id)->first()->isPermanentlyRejected());
        }
    }

    public function test_a_full_rejected_team_stays_closed_to_new_members(): void
    {
        [$org, $event] = $this->competition();
        [$leader, , $team] = $this->teamWithMember($event);

        // The team has exactly as many members as it allows.
        $team->update(['max_members' => 2]);
        $this->submit($leader, $team);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson(
            "/api/v1/org/events/{$event->slug}/teams/{$team->id}/reject",
            ['reason' => 'Please rename the team.']
        )->assertOk();

        $this->assertFalse($team->fresh()->is_recruiting);
    }

    public function test_a_draft_team_cannot_be_approved(): void
    {
        [$org, $event] = $this->competition();
        $team = Team::find($this->createTeam(User::factory()->create(), $event)['id']);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")->assertStatus(422);
    }

    public function test_another_organization_cannot_review_the_team(): void
    {
        [, $event] = $this->competition();
        [$leader, , $team] = $this->teamWithMember($event);
        $this->submit($leader, $team);

        Sanctum::actingAs($this->makeOrganization(), ['*'], 'organization');

        $this->getJson("/api/v1/org/events/{$event->slug}/teams")->assertStatus(403);
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")->assertStatus(403);
    }

    public function test_a_team_of_another_event_is_not_found_under_this_event(): void
    {
        [$org, $event] = $this->competition();
        [, $other] = $this->competition([], $org);
        [$leader, , $team] = $this->teamWithMember($other);
        $this->submit($leader, $team);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")->assertStatus(404);
    }

    public function test_a_student_cannot_use_the_team_review_routes(): void
    {
        [, $event] = $this->competition();

        Sanctum::actingAs(User::factory()->create());

        $this->getJson("/api/v1/org/events/{$event->slug}/teams")->assertStatus(401);
    }

    // ── Individual approval notifies the student ──────────────

    public function test_approving_and_rejecting_an_applicant_notifies_the_student(): void
    {
        $org = $this->makeOrganization();
        $workshop = $this->makeEvent($org, ['type' => Event::TYPE_WORKSHOP]);
        $approved = User::factory()->create();
        $rejected = User::factory()->create();

        $regA = EventRegistration::create(['event_id' => $workshop->id, 'user_id' => $approved->id, 'status' => 'pending']);
        $regB = EventRegistration::create(['event_id' => $workshop->id, 'user_id' => $rejected->id, 'status' => 'pending']);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$workshop->slug}/registrations/{$regA->id}/approve")->assertOk();
        $this->patchJson("/api/v1/org/events/{$workshop->slug}/registrations/{$regB->id}/reject", ['reason' => 'The workshop is full.'])->assertOk();

        $this->assertSame('registration_approved', $approved->notifications()->first()->data['kind']);
        $this->assertSame('registration_rejected', $rejected->notifications()->first()->data['kind']);
    }

    // ── Leadership transfer ───────────────────────────────────

    public function test_the_leader_can_hand_the_leadership_to_an_approved_member(): void
    {
        [, $event] = $this->competition();
        [$leader, $member, $team] = $this->teamWithMember($event);

        Sanctum::actingAs($leader);

        $this->patchJson("/api/v1/teams/{$team->id}/leader", ['user_id' => $member->id])
            ->assertOk()
            ->assertJsonPath('data.leader.id', $member->id);

        $this->assertSame($member->id, $team->fresh()->created_by);
        $this->assertSame('leader', TeamMember::where('user_id', $member->id)->value('role'));
        $this->assertSame('member', TeamMember::where('user_id', $leader->id)->value('role'));
        $this->assertSame(1, $this->ofKind($member, 'team_leader_changed')->count());

        // The old leader is now an ordinary member: no longer leader-only routes,
        // and free to leave.
        $this->postJson("/api/v1/teams/{$team->id}/submit")->assertStatus(403);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();
    }

    public function test_the_leadership_cannot_go_to_someone_outside_the_team(): void
    {
        [, $event] = $this->competition();
        [$leader, , $team] = $this->teamWithMember($event);
        $outsider = User::factory()->create();

        Sanctum::actingAs($leader);

        $this->patchJson("/api/v1/teams/{$team->id}/leader", ['user_id' => $outsider->id])->assertStatus(422);
        $this->patchJson("/api/v1/teams/{$team->id}/leader", ['user_id' => $leader->id])->assertStatus(422);
        $this->patchJson("/api/v1/teams/{$team->id}/leader", [])->assertStatus(422);
    }

    public function test_only_the_leader_can_transfer_the_leadership(): void
    {
        [, $event] = $this->competition();
        [$leader, $member, $team] = $this->teamWithMember($event);

        Sanctum::actingAs($member);

        $this->patchJson("/api/v1/teams/{$team->id}/leader", ['user_id' => $leader->id])->assertStatus(403);
    }

    // ── helpers ───────────────────────────────────────────────

    /**
     * Returns [organization, event].
     *
     * @param  array<string, mixed>  $participation
     * @return array<int, mixed>
     */
    private function competition(array $participation = [], ?Organization $org = null): array
    {
        $org ??= $this->makeOrganization();
        $title = 'Hack ' . Str::random(6);

        $event = Event::create([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test competition.',
            'type' => Event::TYPE_COMPETITION,
            'status' => Event::STATUS_PUBLISHED,
        ]);

        Competition::create(array_merge(
            ['id' => $event->id, 'participation_type' => 'both', 'min_team_size' => 2, 'max_team_size' => 4],
            $participation
        ));

        return [$org, $event];
    }

    private function makeEvent(Organization $org, array $overrides = []): Event
    {
        $title = 'Event ' . Str::random(6);

        return Event::create(array_merge([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test event.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_PUBLISHED,
        ], $overrides));
    }

    private function makeOrganization(): Organization
    {
        return Organization::create([
            'name' => 'Org ' . Str::random(5),
            'slug' => 'org-' . Str::lower(Str::random(6)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function createTeam(User $leader, Event $event, string $name = 'Alpha'): array
    {
        Sanctum::actingAs($leader);

        return $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => $name, 'max_members' => 4])
            ->assertStatus(201)
            ->json('data');
    }

    /**
     * A team of two: the leader plus one member the leader approved.
     *
     * Returns [leader, member, team].
     *
     * @return array<int, mixed>
     */
    private function teamWithMember(Event $event): array
    {
        return $this->teamWithMemberNamed($event, 'Alpha');
    }

    private function teamWithMemberNamed(Event $event, string $name): array
    {
        $leader = User::factory()->create();
        $member = User::factory()->create();
        $team = Team::find($this->createTeam($leader, $event, $name)['id']);

        Sanctum::actingAs($member);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);

        $request = TeamMember::where('user_id', $member->id)->first();

        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => 'approve'])->assertOk();

        return [$leader, $member, $team];
    }

    private function submit(User $leader, Team $team): void
    {
        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/submit")->assertOk();
    }

    public function test_team_events_show_up_in_the_organization_dashboard_activity(): void
    {
        [$org, $event] = $this->competition();
        [$leader, , $team] = $this->teamWithMember($event);

        $this->submit($leader, $team);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/reject", ['reason' => 'Add one more member please.'])->assertOk();

        $texts = collect($this->getJson('/api/v1/org/dashboard')->assertOk()->json('data.recentActivity'))->pluck('text');

        $this->assertTrue($texts->contains("The team \"Alpha\" was submitted to {$event->title}"));
        $this->assertTrue($texts->contains("The team \"Alpha\" was rejected in {$event->title}"));

        // A second team that gets approved.
        [$leaderB, , $teamB] = $this->teamWithMemberNamed($event, 'Beta');
        $this->submit($leaderB, $teamB);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$teamB->id}/approve")->assertOk();

        $texts = collect($this->getJson('/api/v1/org/dashboard')->json('data.recentActivity'))->pluck('text');
        $this->assertTrue($texts->contains("The team \"Beta\" was approved in {$event->title}"));
    }

    /**
     * The user's notifications of one kind (a member can have several kinds
     * at once, e.g. "accepted into the team" and "team approved").
     */
    private function ofKind(User $user, string $kind)
    {
        return $user->notifications()->get()->filter(fn ($n) => ($n->data['kind'] ?? null) === $kind);
    }
}