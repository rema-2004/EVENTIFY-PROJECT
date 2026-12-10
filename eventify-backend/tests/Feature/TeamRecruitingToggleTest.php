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

class TeamRecruitingToggleTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_approved_team_is_hidden_and_closed_to_requests_until_the_leader_opens_it(): void
    {
        [$org, $event] = $this->competition(min: 2, max: 4);
        [$leader, , $team] = $this->approvedTeam($event, $org, 2);

        $student = User::factory()->create();
        Sanctum::actingAs($student);

        $this->assertSame([], $this->getJson("/api/v1/events/{$event->slug}/teams")->json('data'));
        $this->postJson("/api/v1/teams/{$team->id}/join")
            ->assertStatus(422)
            ->assertJsonPath('message', 'This team is not accepting new members.');
    }

    public function test_the_leader_can_open_an_approved_team_and_students_can_then_find_and_join_it(): void
    {
        [$org, $event] = $this->competition(min: 2, max: 4);
        [$leader, , $team] = $this->approvedTeam($event, $org, 2);

        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/recruiting", ['is_recruiting' => true])
            ->assertOk()
            ->assertJsonPath('data.is_recruiting', true);

        Sanctum::actingAs(User::factory()->create());
        $list = $this->getJson("/api/v1/events/{$event->slug}/teams")->assertOk();
        $this->assertSame([$team->id], collect($list->json('data'))->pluck('id')->all());
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);
    }

    public function test_the_leader_can_close_it_again(): void
    {
        [$org, $event] = $this->competition(min: 2, max: 4);
        [$leader, , $team] = $this->approvedTeam($event, $org, 2);

        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/recruiting", ['is_recruiting' => true])->assertOk();
        $this->patchJson("/api/v1/teams/{$team->id}/recruiting", ['is_recruiting' => false])
            ->assertOk()
            ->assertJsonPath('data.is_recruiting', false);

        Sanctum::actingAs(User::factory()->create());
        $this->assertSame([], $this->getJson("/api/v1/events/{$event->slug}/teams")->json('data'));
    }

    public function test_only_the_leader_can_change_it(): void
    {
        [$org, $event] = $this->competition(min: 2, max: 4);
        [, $members, $team] = $this->approvedTeam($event, $org, 2);

        Sanctum::actingAs($members[0]);
        $this->patchJson("/api/v1/teams/{$team->id}/recruiting", ['is_recruiting' => true])->assertStatus(403);

        Sanctum::actingAs(User::factory()->create());
        $this->patchJson("/api/v1/teams/{$team->id}/recruiting", ['is_recruiting' => true])->assertStatus(403);

        $this->assertFalse($team->fresh()->is_recruiting);
    }

    public function test_a_draft_team_can_stop_and_start_looking_for_members(): void
    {
        [, $event] = $this->competition(min: 2, max: 4);
        $leader = User::factory()->create();

        Sanctum::actingAs($leader);
        $teamId = $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => 'Draft', 'max_members' => 4, 'is_recruiting' => true])
            ->assertStatus(201)->json('data.id');

        $this->patchJson("/api/v1/teams/{$teamId}/recruiting", ['is_recruiting' => false])
            ->assertOk()
            ->assertJsonPath('data.is_recruiting', false);

        Sanctum::actingAs(User::factory()->create());
        $this->assertSame([], $this->getJson("/api/v1/events/{$event->slug}/teams")->json('data'));

        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$teamId}/recruiting", ['is_recruiting' => true])->assertOk();

        Sanctum::actingAs(User::factory()->create());
        $this->assertCount(1, $this->getJson("/api/v1/events/{$event->slug}/teams")->json('data'));
    }

    public function test_a_team_under_review_cannot_change_it(): void
    {
        [, $event] = $this->competition(min: 2, max: 4);
        [$leader, , $team] = $this->submittedTeam($event, 2);

        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/recruiting", ['is_recruiting' => true])->assertStatus(422);
    }

    public function test_a_full_team_cannot_start_looking_for_members(): void
    {
        [$org, $event] = $this->competition(min: 2, max: 2);
        [$leader, , $team] = $this->approvedTeam($event, $org, 2); // 2 of 2

        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/recruiting", ['is_recruiting' => true])
            ->assertStatus(422)
            ->assertJsonPath('message', 'The team is already full.');
    }

    public function test_the_value_is_required_and_must_be_a_boolean(): void
    {
        [$org, $event] = $this->competition(min: 2, max: 4);
        [$leader, , $team] = $this->approvedTeam($event, $org, 2);

        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/recruiting", [])->assertStatus(422);
        $this->patchJson("/api/v1/teams/{$team->id}/recruiting", ['is_recruiting' => 'maybe'])->assertStatus(422);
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

    /** A team of $size people that was submitted but not yet answered. */
    private function submittedTeam(Event $event, int $size): array
    {
        $leader = User::factory()->create();
        Sanctum::actingAs($leader);
        $teamId = $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => 'Alpha', 'max_members' => $event->competition->max_team_size])
            ->assertStatus(201)->json('data.id');
        $team = Team::findOrFail((int) $teamId);

        $members = [];
        for ($i = 1; $i < $size; $i++) {
            $member = User::factory()->create();
            Sanctum::actingAs($member);
            $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);
            $request = TeamMember::where('user_id', $member->id)->where('team_id', $team->id)->first();

            Sanctum::actingAs($leader);
            $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => 'approve'])->assertOk();
            $members[] = $member;
        }

        Sanctum::actingAs($leader);
        $this->postJson("/api/v1/teams/{$team->id}/submit")->assertOk();

        return [$leader, $members, $team->refresh()];
    }

    /** A team of $size people that the organization already approved. */
    private function approvedTeam(Event $event, Organization $org, int $size): array
    {
        [$leader, $members, $team] = $this->submittedTeam($event, $size);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")->assertOk();

        return [$leader, $members, $team->refresh()];
    }
}