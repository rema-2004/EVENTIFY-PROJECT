<?php

namespace Tests\Feature;

use App\Models\Competition;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Team;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TeamInvitationTest extends TestCase
{
    use RefreshDatabase;

    // ── Finding students ──────────────────────────────────────

    public function test_a_name_search_returns_candidates_to_pick_from_without_emails(): void
    {
        [, $event] = $this->competition();
        [$leader, $team] = $this->draftTeam($event);
        User::factory()->create(['name' => 'Sara Ahmad', 'major' => 'CS', 'city' => 'Amman']);
        User::factory()->create(['name' => 'Sara Khaled', 'major' => 'Law', 'city' => 'Irbid']);
        User::factory()->create(['name' => 'Omar']);

        Sanctum::actingAs($leader);
        $data = $this->getJson("/api/v1/teams/{$team->id}/candidates?name=sara")->assertOk()->json('data');

        $this->assertCount(2, $data);
        $this->assertSame(['Sara Ahmad', 'Sara Khaled'], collect($data)->pluck('name')->all());
        $this->assertArrayNotHasKey('email', $data[0]);
        $this->assertSame('CS', $data[0]['major']);
    }

    public function test_the_search_hides_the_leader_members_banned_and_admin_accounts(): void
    {
        [, $event] = $this->competition();
        [$leader, $team] = $this->draftTeam($event);
        User::factory()->create(['name' => 'Sara Banned', 'status' => User::STATUS_BANNED]);
        User::factory()->create(['name' => 'Sara Admin', 'role' => User::ROLE_ADMIN]);
        $ok = User::factory()->create(['name' => 'Sara Ok']);

        Sanctum::actingAs($leader);
        $names = collect($this->getJson("/api/v1/teams/{$team->id}/candidates?name=sara")->json('data'))->pluck('name')->all();

        $this->assertSame(['Sara Ok'], $names);
    }

    public function test_an_email_search_matches_exactly(): void
    {
        [, $event] = $this->competition();
        [$leader, $team] = $this->draftTeam($event);
        $sara = User::factory()->create(['email' => 'sara@example.com']);

        Sanctum::actingAs($leader);
        $this->assertSame([$sara->id], collect($this->getJson("/api/v1/teams/{$team->id}/candidates?email=sara@example.com")->json('data'))->pluck('id')->all());
        $this->assertSame([], $this->getJson("/api/v1/teams/{$team->id}/candidates?email=sara@exam")->json('data'));
        $this->getJson("/api/v1/teams/{$team->id}/candidates?name=s")->assertStatus(422);
    }

    // ── Inviting ──────────────────────────────────────────────

    public function test_the_leader_invites_by_email_and_by_id_and_the_student_is_notified(): void
    {
        [, $event] = $this->competition(max: 4);
        [$leader, $team] = $this->draftTeam($event);
        $byEmail = User::factory()->create(['email' => 'a@example.com']);
        $byId = User::factory()->create();

        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['email' => 'a@example.com'])->assertStatus(201)->assertJsonPath('data.status', 'pending');
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $byId->id])->assertStatus(201);

        $note = $byEmail->notifications()->get()->first(fn ($n) => ($n->data['kind'] ?? null) === 'team_invitation');
        $this->assertNotNull($note);
        $this->assertSame($team->name, $note->data['team_name']);

        $this->getJson("/api/v1/teams/{$team->id}/invitations")->assertOk()->assertJsonCount(2, 'data');
    }

    public function test_only_the_leader_can_invite_and_unknown_students_are_not_found(): void
    {
        [, $event] = $this->competition();
        [$leader, $team] = $this->draftTeam($event);
        $other = User::factory()->create();

        Sanctum::actingAs($other);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $leader->id])->assertStatus(403);

        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['email' => 'nobody@example.com'])->assertStatus(404);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", [])->assertStatus(422);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $leader->id])->assertStatus(422);
    }

    public function test_the_same_student_cannot_be_invited_twice_or_while_registered(): void
    {
        [, $event] = $this->competition();
        [$leader, $team] = $this->draftTeam($event);
        $student = User::factory()->create();
        $registered = User::factory()->create();
        EventRegistration::create(['event_id' => $event->id, 'user_id' => $registered->id, 'status' => 'pending']);

        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $student->id])->assertStatus(201);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $student->id])->assertStatus(422);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $registered->id])->assertStatus(422);
    }

    public function test_pending_invitations_count_toward_the_team_size(): void
    {
        [, $event] = $this->competition(min: 2, max: 3);
        [$leader, $team] = $this->draftTeam($event, max: 3); // leader = 1 of 3
        $a = User::factory()->create();
        $b = User::factory()->create();
        $c = User::factory()->create();

        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $a->id])->assertStatus(201);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $b->id])->assertStatus(201);
        // 1 member + 2 pending = 3 of 3: no room for a third invitation.
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $c->id])->assertStatus(422);

        // Cancelling one frees the seat.
        $invitation = TeamInvitation::where('invited_user_id', $b->id)->first();
        $this->deleteJson("/api/v1/teams/{$team->id}/invitations/{$invitation->id}")->assertOk();
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $c->id])->assertStatus(201);
    }

    public function test_a_join_request_cannot_be_approved_into_a_seat_promised_to_an_invitation(): void
    {
        [, $event] = $this->competition(min: 2, max: 2);
        [$leader, $team] = $this->draftTeam($event, max: 2); // leader = 1 of 2
        $applicant = User::factory()->create();
        $invited = User::factory()->create();

        Sanctum::actingAs($applicant);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);

        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $invited->id])->assertStatus(201);

        $request = TeamMember::where('user_id', $applicant->id)->first();
        $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => 'approve'])->assertStatus(422);
    }

    public function test_a_team_with_pending_invitations_cannot_be_submitted(): void
    {
        [, $event] = $this->competition(min: 1, max: 4);
        [$leader, $team] = $this->draftTeam($event);
        $student = User::factory()->create();

        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $student->id])->assertStatus(201);
        $this->postJson("/api/v1/teams/{$team->id}/submit")->assertStatus(422);

        $invitation = TeamInvitation::first();
        $this->deleteJson("/api/v1/teams/{$team->id}/invitations/{$invitation->id}")->assertOk();
        $this->postJson("/api/v1/teams/{$team->id}/submit")->assertOk();
    }

    // ── Answering ─────────────────────────────────────────────

    public function test_the_student_sees_the_invitation_and_accepts_it_to_join_a_draft_team(): void
    {
        [, $event] = $this->competition();
        [$leader, $team] = $this->draftTeam($event);
        $student = User::factory()->create();

        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $student->id])->assertStatus(201);
        $invitation = TeamInvitation::first();

        Sanctum::actingAs($student);
        $this->getJson('/api/v1/my/invitations')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.team.id', $team->id);

        $this->postJson("/api/v1/invitations/{$invitation->id}/accept")->assertOk();

        $this->assertSame('approved', TeamMember::where('team_id', $team->id)->where('user_id', $student->id)->value('status'));
        $this->assertSame(EventRegistration::STATUS_PENDING, EventRegistration::where('user_id', $student->id)->value('status'));
        $this->assertSame('accepted', $invitation->fresh()->status);
        $this->getJson('/api/v1/my/invitations')->assertJsonCount(0, 'data');

        $note = $leader->notifications()->get()->first(fn ($n) => ($n->data['kind'] ?? null) === 'team_invitation_accepted');
        $this->assertNotNull($note);

        // Answered once only.
        $this->postJson("/api/v1/invitations/{$invitation->id}/accept")->assertStatus(422);
    }

    public function test_accepting_an_invitation_to_an_approved_team_confirms_the_student_and_tells_the_organization(): void
    {
        [$org, $event] = $this->competition(min: 2, max: 4);
        [$leader, $team] = $this->approvedTeam($event, $org);
        $student = User::factory()->create();

        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $student->id])->assertStatus(201);
        $invitation = TeamInvitation::first();

        Sanctum::actingAs($student);
        $this->postJson("/api/v1/invitations/{$invitation->id}/accept")->assertOk();

        $this->assertSame(EventRegistration::STATUS_CONFIRMED, EventRegistration::where('user_id', $student->id)->value('status'));
        $note = $org->notifications()->get()->first(fn ($n) => ($n->data['kind'] ?? null) === 'team_member_joined');
        $this->assertNotNull($note);
    }

    public function test_the_student_can_decline_and_the_leader_is_told(): void
    {
        [, $event] = $this->competition();
        [$leader, $team] = $this->draftTeam($event);
        $student = User::factory()->create();

        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $student->id])->assertStatus(201);
        $invitation = TeamInvitation::first();

        Sanctum::actingAs($student);
        $this->postJson("/api/v1/invitations/{$invitation->id}/reject")->assertOk();

        $this->assertSame('rejected', $invitation->fresh()->status);
        $this->assertNull(TeamMember::where('user_id', $student->id)->first());
        $note = $leader->notifications()->get()->first(fn ($n) => ($n->data['kind'] ?? null) === 'team_invitation_rejected');
        $this->assertNotNull($note);
    }

    public function test_nobody_else_can_answer_a_cancelled_or_someone_elses_invitation(): void
    {
        [, $event] = $this->competition();
        [$leader, $team] = $this->draftTeam($event);
        $student = User::factory()->create();

        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $student->id])->assertStatus(201);
        $invitation = TeamInvitation::first();

        Sanctum::actingAs(User::factory()->create());
        $this->postJson("/api/v1/invitations/{$invitation->id}/accept")->assertStatus(404);
        $this->postJson("/api/v1/invitations/{$invitation->id}/reject")->assertStatus(404);

        Sanctum::actingAs($leader);
        $this->deleteJson("/api/v1/teams/{$team->id}/invitations/{$invitation->id}")->assertOk();

        Sanctum::actingAs($student);
        $this->postJson("/api/v1/invitations/{$invitation->id}/accept")->assertStatus(422);
    }

    public function test_accepting_fails_when_the_student_registered_for_the_event_in_the_meantime(): void
    {
        [, $event] = $this->competition();
        [$leader, $team] = $this->draftTeam($event);
        $student = User::factory()->create();

        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $student->id])->assertStatus(201);
        $invitation = TeamInvitation::first();

        EventRegistration::create(['event_id' => $event->id, 'user_id' => $student->id, 'status' => 'pending']);

        Sanctum::actingAs($student);
        $this->postJson("/api/v1/invitations/{$invitation->id}/accept")->assertStatus(422);
        $this->assertSame('pending', $invitation->fresh()->status);
    }

    // ── Helpers ───────────────────────────────────────────────

    private function competition(int $min = 2, int $max = 4): array
    {
        $org = Organization::create([
            'name' => 'Tech Org', 'slug' => 'org-' . Str::lower(Str::random(5)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123', 'status' => Organization::STATUS_APPROVED,
        ]);
        $title = 'Hack ' . Str::random(5);
        $event = Event::create([
            'organization_id' => $org->id, 'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'x', 'type' => Event::TYPE_COMPETITION, 'status' => Event::STATUS_PUBLISHED,
            'capacity' => 20, 'location' => 'Amman',
            'registration_start_date' => now()->subDays(2),
            'registration_deadline' => now()->addDays(5),
            'start_date' => now()->addDays(10),
            'end_date' => now()->addDays(11),
        ]);
        Competition::create(['id' => $event->id, 'participation_type' => 'both', 'min_team_size' => $min, 'max_team_size' => $max]);

        return [$org, $event];
    }

    /** @return array{0: User, 1: Team} */
    private function draftTeam(Event $event, ?int $max = null): array
    {
        $leader = User::factory()->create();
        Sanctum::actingAs($leader);
        $teamId = $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => 'Alpha', 'max_members' => $max ?? $event->competition->max_team_size])
            ->assertStatus(201)->json('data.id');

        return [$leader, Team::findOrFail((int) $teamId)];
    }

    /** A team of 2 (leader + 1) approved by the organization. @return array{0: User, 1: Team} */
    private function approvedTeam(Event $event, Organization $org): array
    {
        [$leader, $team] = $this->draftTeam($event);

        $member = User::factory()->create();
        Sanctum::actingAs($member);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);
        $request = TeamMember::where('user_id', $member->id)->where('team_id', $team->id)->first();

        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => 'approve'])->assertOk();
        $this->postJson("/api/v1/teams/{$team->id}/submit")->assertOk();

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")->assertOk();

        return [$leader, $team->refresh()];
    }
}