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

class TeamMembershipNotificationsTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_leader_is_told_about_a_new_join_request(): void
    {
        [$leader, $student, $team] = $this->setUpTeam();

        Sanctum::actingAs($student);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);

        $note = $leader->notifications()->first();
        $this->assertNotNull($note);
        $this->assertSame('team_join_request', $note->data['kind']);
        $this->assertSame($team->id, $note->data['team_id']);
        $this->assertStringContainsString($student->name, $note->data['message']);
        $this->assertCount(0, $student->notifications);
    }

    public function test_the_student_is_told_when_the_leader_approves(): void
    {
        [$leader, $student, $team] = $this->setUpTeam();
        $this->requestToJoin($student, $team);

        $this->respond($leader, $team, $student, 'approve');

        $note = $student->notifications()->first();
        $this->assertSame('team_join_approved', $note->data['kind']);
        $this->assertSame($team->id, $note->data['team_id']);
    }

    public function test_the_student_is_told_when_the_leader_rejects(): void
    {
        [$leader, $student, $team] = $this->setUpTeam();
        $this->requestToJoin($student, $team);

        $this->respond($leader, $team, $student, 'reject');

        $this->assertSame('team_join_rejected', $student->notifications()->first()->data['kind']);
    }

    public function test_a_refused_response_sends_no_notification(): void
    {
        [$leader, $student, $team] = $this->setUpTeam();
        $this->requestToJoin($student, $team);
        $this->respond($leader, $team, $student, 'approve');
        $before = $student->notifications()->count();

        // Answering the same request twice is refused and stays silent.
        $request = TeamMember::where('user_id', $student->id)->first();
        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => 'reject'])
            ->assertStatus(422);

        $this->assertSame($before, $student->notifications()->count());
    }

    private function requestToJoin(User $student, Team $team): void
    {
        Sanctum::actingAs($student);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);
    }

    private function respond(User $leader, Team $team, User $student, string $action): void
    {
        $request = TeamMember::where('user_id', $student->id)->first();

        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => $action])->assertOk();
    }

    /** @return array{0: User, 1: User, 2: Team} leader, student, team */
    private function setUpTeam(): array
    {
        $org = Organization::create([
            'name' => 'Org ' . Str::random(5),
            'slug' => 'org-' . Str::lower(Str::random(6)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);

        $title = 'Hack ' . Str::random(6);
        $event = Event::create([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test competition.',
            'type' => Event::TYPE_COMPETITION,
            'status' => Event::STATUS_PUBLISHED,
        ]);
        Competition::create(['id' => $event->id, 'participation_type' => 'both', 'min_team_size' => 2, 'max_team_size' => 4]);

        $leader = User::factory()->create();
        $student = User::factory()->create();

        Sanctum::actingAs($leader);
        $teamId = $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => 'Alpha', 'max_members' => 4])
            ->assertStatus(201)->json('data.id');

        return [$leader, $student, Team::find($teamId)];
    }
}