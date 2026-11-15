<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TeamBrowsingAndCancelJoinTest extends TestCase
{
    use RefreshDatabase;

    private function makeCompetition(): Event
    {
        $organization = Organization::first() ?? Organization::create([
            'name' => 'Test Organization',
            'slug' => 'test-organization',
            'email' => 'org@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);

        $title = 'Hackathon ' . Str::random(6);

        return Event::create([
            'organization_id' => $organization->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A team competition.',
            'type' => Event::TYPE_COMPETITION,
            'participation_type' => 'team',
            'min_team_size' => 2,
            'max_team_size' => 4,
            'status' => Event::STATUS_PUBLISHED,
        ]);
    }

    public function test_student_can_list_teams_and_view_team_details(): void
    {
        $leader = User::factory()->create();
        $viewer = User::factory()->create();
        $competition = $this->makeCompetition();

        Sanctum::actingAs($leader);
        $createRes = $this->postJson("/api/v1/events/{$competition->slug}/teams", [
            'name' => 'Alpha Builders',
            'description' => 'Building AI tools',
            'max_members' => 4,
            'is_recruiting' => true,
            'skills' => ['Laravel', 'React'],
        ])->assertStatus(201);

        $teamId = $createRes->json('data.id');

        Sanctum::actingAs($viewer);

        $this->getJson("/api/v1/events/{$competition->slug}/teams")
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.0.name', 'Alpha Builders');

        $this->getJson("/api/v1/teams/{$teamId}")
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.id', $teamId)
            ->assertJsonPath('data.name', 'Alpha Builders');
    }

    public function test_student_can_cancel_their_pending_join_request(): void
    {
        $leader = User::factory()->create();
        $applicant = User::factory()->create();
        $competition = $this->makeCompetition();

        Sanctum::actingAs($leader);
        $teamId = $this->postJson("/api/v1/events/{$competition->slug}/teams", [
            'name' => 'Beta Coders',
            'max_members' => 4,
            'is_recruiting' => true,
        ])->json('data.id');

        Sanctum::actingAs($applicant);
        $this->postJson("/api/v1/teams/{$teamId}/join")->assertStatus(201);

        $this->deleteJson("/api/v1/teams/{$teamId}/join")
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertDatabaseHas('team_members', [
            'team_id' => $teamId,
            'user_id' => $applicant->id,
            'status' => 'left',
        ]);
    }

    public function test_cancelling_when_no_pending_request_exists_is_rejected(): void
    {
        $leader = User::factory()->create();
        $stranger = User::factory()->create();
        $competition = $this->makeCompetition();

        Sanctum::actingAs($leader);
        $teamId = $this->postJson("/api/v1/events/{$competition->slug}/teams", [
            'name' => 'Gamma Squad',
            'max_members' => 3,
            'is_recruiting' => true,
        ])->json('data.id');

        Sanctum::actingAs($stranger);
        $this->deleteJson("/api/v1/teams/{$teamId}/join")
            ->assertStatus(404)
            ->assertJsonPath('success', false);
    }

    public function test_unknown_team_returns_404_and_guest_is_unauthorized(): void
    {
        $this->getJson('/api/v1/teams/99999')->assertStatus(401);

        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/v1/teams/99999')->assertStatus(404);
    }
}