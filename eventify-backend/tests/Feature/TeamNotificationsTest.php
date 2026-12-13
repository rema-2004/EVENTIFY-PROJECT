<?php

namespace Tests\Feature;

use App\Models\Competition;
use App\Models\Event;
use App\Models\Organization;
use App\Models\Team;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TeamNotificationsTest extends TestCase
{
    use RefreshDatabase;

    // ── Cancelled invitation ──────────────────────────────────

    public function test_cancelling_an_invitation_tells_the_invited_student(): void
    {
        [$org, $event] = $this->competition();
        [$leader, $team] = $this->draftTeam($event);
        $student = User::factory()->create();

        $invitation = $this->invite($leader, $team, $student);

        Sanctum::actingAs($leader);
        $this->deleteJson("/api/v1/teams/{$team->id}/invitations/{$invitation->id}")->assertOk();

        $note = $this->noteOf($student, 'team_invitation_cancelled');

        $this->assertNotNull($note);
        $this->assertSame($invitation->id, $note->data['invitation_id']);
        $this->assertSame($leader->name, $note->data['leader_name']);
        $this->assertSame($team->id, $note->data['team_id']);
        $this->assertSame('Alpha', $note->data['team_name']);
        $this->assertSame($event->id, $note->data['event_id']);
        $this->assertSame($event->slug, $note->data['event_slug']);
        $this->assertSame($event->title, $note->data['event_title']);
        $this->assertSame($org->name, $note->data['organization_name']);
        $this->assertStringContainsString('Alpha', $note->data['message']);
        $this->assertStringContainsString($event->title, $note->data['message']);
    }

    public function test_only_the_invited_student_is_told_about_the_cancellation(): void
    {
        [, $event] = $this->competition();
        [$leader, $team] = $this->draftTeam($event);
        $invited = User::factory()->create();
        $other = User::factory()->create();

        $invitation = $this->invite($leader, $team, $invited);
        $this->invite($leader, $team, $other);

        Sanctum::actingAs($leader);
        $this->deleteJson("/api/v1/teams/{$team->id}/invitations/{$invitation->id}")->assertOk();

        $this->assertNotNull($this->noteOf($invited, 'team_invitation_cancelled'));
        $this->assertNull($this->noteOf($other, 'team_invitation_cancelled'));
        $this->assertNull($this->noteOf($leader, 'team_invitation_cancelled'));
    }

    public function test_nothing_is_sent_when_the_cancellation_is_refused(): void
    {
        [, $event] = $this->competition();
        [$leader, $team] = $this->draftTeam($event);
        $student = User::factory()->create();
        $answered = User::factory()->create();

        $pending = $this->invite($leader, $team, $student);
        $declined = $this->invite($leader, $team, $answered);
        $declined->update(['status' => TeamInvitation::STATUS_REJECTED, 'responded_at' => now()]);

        // Someone who is not the leader.
        Sanctum::actingAs(User::factory()->create());
        $this->deleteJson("/api/v1/teams/{$team->id}/invitations/{$pending->id}")->assertStatus(403);

        // Already answered.
        Sanctum::actingAs($leader);
        $this->deleteJson("/api/v1/teams/{$team->id}/invitations/{$declined->id}")->assertStatus(422);

        $this->assertNull($this->noteOf($student, 'team_invitation_cancelled'));
        $this->assertNull($this->noteOf($answered, 'team_invitation_cancelled'));
        $this->assertSame('pending', $pending->fresh()->status);
    }

    public function test_inviting_and_cancelling_again_sends_a_second_notification(): void
    {
        [, $event] = $this->competition();
        [$leader, $team] = $this->draftTeam($event);
        $student = User::factory()->create();

        $first = $this->invite($leader, $team, $student);

        Sanctum::actingAs($leader);
        $this->deleteJson("/api/v1/teams/{$team->id}/invitations/{$first->id}")->assertOk();

        // Invite again and cancel again: a second notification, not a duplicate of the first.
        $second = $this->invite($leader, $team, $student);
        Sanctum::actingAs($leader);
        $this->deleteJson("/api/v1/teams/{$team->id}/invitations/{$second->id}")->assertOk();

        $this->assertSame(2, $student->notifications()->where('data->kind', 'team_invitation_cancelled')->count());
    }

    // ── team_leader_changed carries the same fields everywhere ─

    public function test_handing_the_team_over_by_hand_sends_the_full_payload(): void
    {
        [$org, $event] = $this->competition();
        [$leader, $team, $member] = $this->teamWithMember($event);

        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/leader", ['user_id' => $member->id])->assertOk();

        $note = $this->noteOf($member, 'team_leader_changed');

        $this->assertNotNull($note);
        $this->assertFullLeaderPayload($note->data, $org, $event, $team);
    }

    public function test_an_admin_deleting_the_leader_sends_the_same_payload(): void
    {
        [$org, $event] = $this->competition();
        [$leader, $team, $member] = $this->teamWithMember($event);

        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $this->deleteJson("/api/v1/admin/users/{$leader->id}", ['reason' => 'Fake account'])->assertOk();

        $note = $this->noteOf($member, 'team_leader_changed');

        $this->assertNotNull($note);
        $this->assertFullLeaderPayload($note->data, $org, $event, $team);
    }

    public function test_both_ways_of_changing_the_leader_have_exactly_the_same_fields(): void
    {
        [, $event] = $this->competition();

        [$leaderA, $teamA, $memberA] = $this->teamWithMember($event);
        Sanctum::actingAs($leaderA);
        $this->patchJson("/api/v1/teams/{$teamA->id}/leader", ['user_id' => $memberA->id])->assertOk();
        $byHand = array_keys($this->noteOf($memberA, 'team_leader_changed')->data);

        [$leaderB, , $memberB] = $this->teamWithMember($event, 'Beta');
        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $this->deleteJson("/api/v1/admin/users/{$leaderB->id}")->assertOk();
        $onDeletion = array_keys($this->noteOf($memberB, 'team_leader_changed')->data);

        sort($byHand);
        sort($onDeletion);
        $this->assertSame($byHand, $onDeletion);
    }

    // ── Helpers ───────────────────────────────────────────────

    /** @param array<string, mixed> $data */
    private function assertFullLeaderPayload(array $data, Organization $org, Event $event, Team $team): void
    {
        $this->assertSame('team_leader_changed', $data['kind']);
        $this->assertSame($team->id, $data['team_id']);
        $this->assertSame('Alpha', $data['team_name']);
        $this->assertSame($event->id, $data['event_id']);
        $this->assertSame($event->slug, $data['event_slug']);
        $this->assertSame($event->title, $data['event_title']);
        $this->assertSame($org->name, $data['organization_name']);
        $this->assertStringContainsString('Alpha', $data['message']);
    }

    private function noteOf(User $user, string $kind): ?object
    {
        return $user->notifications()->get()->first(fn ($n) => ($n->data['kind'] ?? null) === $kind);
    }

    private function invite(User $leader, Team $team, User $student): TeamInvitation
    {
        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/invitations", ['user_id' => $student->id])->assertStatus(201);

        return TeamInvitation::where('team_id', $team->id)->where('invited_user_id', $student->id)->latest('id')->firstOrFail();
    }

    /** The organization and its published competition: [$org, $event]. */
    private function competition(): array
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
            'capacity' => 50, 'location' => 'Amman',
            'registration_start_date' => now()->subDays(2),
            'registration_deadline' => now()->addDays(5),
            'start_date' => now()->addDays(10),
            'end_date' => now()->addDays(11),
        ]);
        Competition::create(['id' => $event->id, 'participation_type' => 'both', 'min_team_size' => 2, 'max_team_size' => 4]);

        return [$org, $event];
    }

    /** A new leader with a draft team: [$leader, $team]. */
    private function draftTeam(Event $event, string $name = 'Alpha'): array
    {
        $leader = User::factory()->create();
        Sanctum::actingAs($leader);
        $teamId = $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => $name, 'max_members' => 4])
            ->assertStatus(201)->json('data.id');

        return [$leader, Team::findOrFail((int) $teamId)];
    }

    /** A draft team with one approved member: [$leader, $team, $member]. */
    private function teamWithMember(Event $event, string $name = 'Alpha'): array
    {
        [$leader, $team] = $this->draftTeam($event, $name);

        $member = User::factory()->create();
        Sanctum::actingAs($member);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);
        $request = TeamMember::where('user_id', $member->id)->where('team_id', $team->id)->first();

        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => 'approve'])->assertOk();

        return [$leader, $team, $member];
    }
}