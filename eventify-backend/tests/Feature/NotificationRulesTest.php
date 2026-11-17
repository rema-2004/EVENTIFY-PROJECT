<?php

namespace Tests\Feature;

use App\Models\Competition;
use App\Models\Event;
use App\Models\Organization;
use App\Models\Team;
use App\Models\TeamMember;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class NotificationRulesTest extends TestCase
{
    use RefreshDatabase;

    // ── Individuals ───────────────────────────────────────────

    public function test_the_organization_is_not_notified_when_someone_registers(): void
    {
        [$org, $event] = $this->competition();

        Sanctum::actingAs(User::factory()->create());
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);

        $this->assertSame(0, $org->notifications()->count());
    }

    public function test_the_organization_is_notified_when_an_individual_cancels(): void
    {
        [$org, $event] = $this->competition();
        $student = User::factory()->create(['name' => 'Sara Ahmad']);

        Sanctum::actingAs($student);
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        $note = $this->ofKind($org, 'registration_cancelled')->first();

        $this->assertNotNull($note);
        $this->assertSame('Sara Ahmad', $note->data['student_name']);
        $this->assertSame($event->title, $note->data['event_title']);
        $this->assertSame($event->id, $note->data['event_id']);
        $this->assertSame($event->slug, $note->data['event_slug']);
        $this->assertStringContainsString('Sara Ahmad', $note->data['message']);
    }

    // ── Teams ─────────────────────────────────────────────────

    public function test_withdrawing_a_join_request_notifies_nobody(): void
    {
        [$org, $event] = $this->competition();
        $leader = User::factory()->create();
        $team = $this->team($event, $leader);
        $before = $leader->notifications()->count();

        $asker = User::factory()->create();
        Sanctum::actingAs($asker);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);

        $afterRequest = $leader->notifications()->count();
        $this->assertSame($before + 1, $afterRequest); // only the new request itself

        $this->deleteJson("/api/v1/teams/{$team->id}/join")->assertOk();

        $this->assertSame($afterRequest, $leader->notifications()->count());
        $this->assertSame(0, $org->notifications()->count());
    }

    public function test_withdrawing_a_pending_request_through_cancel_notifies_nobody_either(): void
    {
        [$org, $event] = $this->competition();
        $leader = User::factory()->create();
        $team = $this->team($event, $leader);

        $asker = User::factory()->create();
        Sanctum::actingAs($asker);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);
        $count = $leader->notifications()->count();

        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        $this->assertSame($count, $leader->notifications()->count());
        $this->assertSame(0, $this->ofKind($org, 'team_member_left')->count());
    }

    public function test_a_member_leaving_a_team_not_yet_approved_notifies_only_the_leader(): void
    {
        [$org, $event] = $this->competition();
        [$leader, $member, $team] = $this->teamWithMember($event);

        Sanctum::actingAs($member);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        $note = $this->ofKind($leader, 'team_member_left')->first();
        $this->assertNotNull($note);
        $this->assertSame($member->name, $note->data['student_name']);
        $this->assertSame($team->name, $note->data['team_name']);
        $this->assertSame($event->title, $note->data['event_title']);
        $this->assertSame(0, $org->notifications()->count());
    }

    public function test_a_member_leaving_an_approved_team_notifies_the_leader_and_the_organization(): void
    {
        [$org, $event] = $this->competition();
        [$leader, $member, $team] = $this->teamWithMember($event);

        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/submit")->assertOk();
        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")->assertOk();

        Sanctum::actingAs($member);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        $this->assertSame(1, $this->ofKind($leader, 'team_member_left')->count());

        $forOrg = $this->ofKind($org, 'team_member_left')->first();
        $this->assertNotNull($forOrg);
        $this->assertSame($team->name, $forOrg->data['team_name']);
        $this->assertSame($member->name, $forOrg->data['student_name']);
    }

    // ── The separate fields ───────────────────────────────────

    public function test_notifications_carry_the_separate_name_fields(): void
    {
        [$org, $event] = $this->competition();
        [$leader, $member, $team] = $this->teamWithMember($event);

        // Join request (to the leader) and its answer (to the member).
        $joinRequest = $this->ofKind($leader, 'team_join_request')->first();
        $this->assertSame($member->name, $joinRequest->data['student_name']);
        $this->assertSame($team->name, $joinRequest->data['team_name']);
        $this->assertSame($event->title, $joinRequest->data['event_title']);

        $answer = $this->ofKind($member, 'team_join_approved')->first();
        $this->assertSame($team->name, $answer->data['team_name']);
        $this->assertSame($event->title, $answer->data['event_title']);

        // Team submitted (to the organization).
        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/submit")->assertOk();

        $submitted = $this->ofKind($org, 'team_submitted')->first();
        $this->assertSame($team->name, $submitted->data['team_name']);
        $this->assertSame($event->title, $submitted->data['event_title']);

        // Team approved (to the members).
        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")->assertOk();

        $approved = $this->ofKind($member, 'team_approved')->first();
        $this->assertSame($team->name, $approved->data['team_name']);
        $this->assertSame($event->title, $approved->data['event_title']);
        $this->assertSame($org->name, $approved->data['organization_name']);
    }

    public function test_applicant_decisions_carry_the_event_and_organization_names(): void
    {
        [$org, $event] = $this->competition();
        $student = User::factory()->create();

        Sanctum::actingAs($student);
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);
        $registrationId = \App\Models\EventRegistration::where('user_id', $student->id)->value('id');

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/registrations/{$registrationId}/approve")->assertOk();

        $note = $this->ofKind($student, 'registration_approved')->first();
        $this->assertSame($event->title, $note->data['event_title']);
        $this->assertSame($org->name, $note->data['organization_name']);
    }

    // ── Helpers ───────────────────────────────────────────────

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
        ]);
        Competition::create(['id' => $event->id, 'participation_type' => 'both', 'min_team_size' => 2, 'max_team_size' => 4]);

        return [$org, $event];
    }

    private function team(Event $event, User $leader): Team
    {
        Sanctum::actingAs($leader);
        $id = $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => 'Alpha', 'max_members' => 4])
            ->assertStatus(201)->json('data.id');

        return Team::find($id);
    }

    /** @return array{0: User, 1: User, 2: Team} */
    private function teamWithMember(Event $event): array
    {
        $leader = User::factory()->create();
        $member = User::factory()->create();
        $team = $this->team($event, $leader);

        Sanctum::actingAs($member);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);

        $request = TeamMember::where('user_id', $member->id)->first();
        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => 'approve'])->assertOk();

        return [$leader, $member, $team];
    }

    private function ofKind(object $notifiable, string $kind)
    {
        return $notifiable->notifications()->get()->filter(fn ($n) => ($n->data['kind'] ?? null) === $kind);
    }
}