<?php

namespace Tests\Feature;

use App\Models\Competition;
use App\Models\Event;
use App\Models\Organization;
use App\Models\Team;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TeamVacancyTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_leader_publishes_a_vacancy_and_the_team_is_listed_with_it(): void
    {
        [$event, $leader, $team] = $this->makeTeam();

        Sanctum::actingAs($leader);
        $this->putJson("/api/v1/teams/{$team->id}/vacancy", [
            'role' => 'Backend developer',
            'skills' => ['Laravel', 'MySQL', 'laravel'],
            'description' => 'We need someone for the API.',
        ])->assertOk()
            ->assertJsonPath('data.is_recruiting', true)
            ->assertJsonPath('data.vacancy.role', 'Backend developer')
            ->assertJsonPath('data.vacancy.skills', ['Laravel', 'MySQL'])
            ->assertJsonPath('data.vacancy.description', 'We need someone for the API.');

        Sanctum::actingAs(User::factory()->create());
        $this->getJson("/api/v1/events/{$event->slug}/teams")
            ->assertOk()
            ->assertJsonPath('data.0.vacancy.role', 'Backend developer');
    }

    public function test_there_is_one_vacancy_per_team_and_a_new_one_replaces_it(): void
    {
        [, $leader, $team] = $this->makeTeam();

        Sanctum::actingAs($leader);
        $this->putJson("/api/v1/teams/{$team->id}/vacancy", ['role' => 'Designer'])->assertOk();
        $this->putJson("/api/v1/teams/{$team->id}/vacancy", ['role' => 'Tester', 'skills' => ['QA']])
            ->assertOk()
            ->assertJsonPath('data.vacancy.role', 'Tester')
            ->assertJsonPath('data.vacancy.description', null);
    }

    public function test_removing_the_vacancy_stops_the_search_for_members(): void
    {
        [$event, $leader, $team] = $this->makeTeam();

        Sanctum::actingAs($leader);
        $this->putJson("/api/v1/teams/{$team->id}/vacancy", ['role' => 'Designer'])->assertOk();
        $this->deleteJson("/api/v1/teams/{$team->id}/vacancy")
            ->assertOk()
            ->assertJsonPath('data.is_recruiting', false)
            ->assertJsonPath('data.vacancy', null);

        Sanctum::actingAs(User::factory()->create());
        $this->assertSame([], $this->getJson("/api/v1/events/{$event->slug}/teams")->json('data'));
    }

    public function test_turning_the_search_off_also_takes_the_vacancy_down(): void
    {
        [, $leader, $team] = $this->makeTeam();

        Sanctum::actingAs($leader);
        $this->putJson("/api/v1/teams/{$team->id}/vacancy", ['role' => 'Designer'])->assertOk();
        $this->patchJson("/api/v1/teams/{$team->id}/recruiting", ['is_recruiting' => false])
            ->assertOk()
            ->assertJsonPath('data.vacancy', null);
        $this->assertNull($team->fresh()->vacancy_role);
    }

    public function test_the_role_is_required_and_only_the_leader_can_publish(): void
    {
        [, $leader, $team] = $this->makeTeam();

        Sanctum::actingAs($leader);
        $this->putJson("/api/v1/teams/{$team->id}/vacancy", [])->assertStatus(422);
        $this->putJson("/api/v1/teams/{$team->id}/vacancy", ['role' => str_repeat('a', 101)])->assertStatus(422);

        Sanctum::actingAs(User::factory()->create());
        $this->putJson("/api/v1/teams/{$team->id}/vacancy", ['role' => 'Designer'])->assertStatus(403);
        $this->deleteJson("/api/v1/teams/{$team->id}/vacancy")->assertStatus(403);
    }

    /** @return array{0: Event, 1: User, 2: Team} */
    private function makeTeam(): array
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
        Competition::create(['id' => $event->id, 'participation_type' => 'both', 'min_team_size' => 2, 'max_team_size' => 4]);

        $leader = User::factory()->create();
        Sanctum::actingAs($leader);
        $teamId = $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => 'Alpha', 'max_members' => 4, 'is_recruiting' => false])
            ->assertStatus(201)->json('data.id');

        return [$event, $leader, Team::findOrFail((int) $teamId)];
    }
}