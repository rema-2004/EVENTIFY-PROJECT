<?php

namespace Tests\Feature;

use App\Models\Competition;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Skill;
use App\Models\Team;
use App\Models\TeamMember;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ApplicantScopeAndTeamInfoTest extends TestCase
{
    use RefreshDatabase;

    public function test_applicants_can_be_split_into_individuals_and_team_members(): void
    {
        [$org, $event] = $this->competition();
        $solo = User::factory()->create();
        $inTeam = User::factory()->create();
        $team = $this->team($event, $inTeam);

        EventRegistration::create(['event_id' => $event->id, 'user_id' => $solo->id, 'status' => 'pending']);
        EventRegistration::where('user_id', $inTeam->id)->update(['team_id' => $team->id]);

        Sanctum::actingAs($org, ['*'], 'organization');
        $url = "/api/v1/org/events/{$event->slug}/registrations";

        // Without a scope: everybody, each marked.
        $all = collect($this->getJson($url)->assertOk()->json('data'));
        $this->assertCount(2, $all);
        $this->assertTrue($all->firstWhere('team_id', $team->id)['is_team_member']);
        $this->assertFalse($all->firstWhere('team_id', null)['is_team_member']);

        $individuals = $this->getJson("$url?scope=individuals")->assertOk();
        $this->assertCount(1, $individuals->json('data'));
        $this->assertNull($individuals->json('data.0.team_id'));
        $this->assertSame(1, $individuals->json('meta.counts.all'));

        $teams = $this->getJson("$url?scope=teams")->assertOk();
        $this->assertCount(1, $teams->json('data'));
        $this->assertSame($team->id, $teams->json('data.0.team_id'));
        $this->assertSame(1, $teams->json('meta.counts.all'));

        // An unknown scope is ignored.
        $this->assertCount(2, $this->getJson("$url?scope=everyone")->json('data'));
    }

    public function test_the_team_list_carries_the_event_and_its_team_size_limits(): void
    {
        [$org, $event] = $this->competition();
        $team = $this->team($event, User::factory()->create());
        $team->update(['submission_status' => Team::SUBMISSION_SUBMITTED, 'submitted_at' => now()]);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->getJson("/api/v1/org/events/{$event->slug}/teams")
            ->assertOk()
            ->assertJsonPath('data.0.event', [
                'id' => $event->id,
                'slug' => $event->slug,
                'title' => $event->title,
                'min_team_size' => 2,
                'max_team_size' => 4,
            ]);
    }

    public function test_a_join_request_shows_the_photo_headline_and_skills(): void
    {
        [, $event] = $this->competition();
        $leader = User::factory()->create();
        $team = $this->team($event, $leader);

        $requester = User::factory()->create(['headline' => 'Data Scientist', 'avatar' => 'avatars/x.png']);
        $skill = Skill::firstOrCreate(['slug' => 'python'], ['name' => 'Python']);
        $requester->skills()->attach($skill->id);

        Sanctum::actingAs($requester);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);

        Sanctum::actingAs($leader);
        $user = $this->getJson("/api/v1/teams/{$team->id}/requests")->assertOk()->json('data.0.user');

        $this->assertSame('Data Scientist', $user['headline']);
        $this->assertSame(['Python'], $user['skills']);
        $this->assertStringContainsString('avatars/x.png', $user['avatar']);
    }

    private function competition(): array
    {
        $org = Organization::create([
            'name' => 'Org', 'slug' => 'org-' . Str::lower(Str::random(5)),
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
}