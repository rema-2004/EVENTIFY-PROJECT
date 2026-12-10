<?php

namespace Tests\Feature;

use App\Models\Competition;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Team;
use App\Models\TeamMember;
use App\Models\User;
use App\Support\IncompleteTeams;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ApprovedTeamTest extends TestCase
{
    use RefreshDatabase;

    // ── Leaving ───────────────────────────────────────────────

    public function test_an_approved_team_stays_approved_when_a_member_leaves_and_keeps_the_seat(): void
    {
        [$org, $event] = $this->competition(capacity: 10);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3); // leader + 2 members

        Sanctum::actingAs($members[0]);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        $team->refresh();
        $this->assertSame('approved', $team->submission_status);
        $this->assertSame(1, $team->reserved_seats);
        $this->assertSame(EventRegistration::STATUS_CONFIRMED, EventRegistration::where('user_id', $leader->id)->value('status'));
        $this->assertSame(EventRegistration::STATUS_CANCELLED, EventRegistration::where('user_id', $members[0]->id)->value('status'));

        // 2 accepted + 1 kept for the team.
        $event->refresh();
        $this->assertSame(2, $event->confirmedCount());
        $this->assertSame(1, $event->reservedSeatsCount());
        $this->assertSame(7, $event->freeSeats());
    }

    public function test_the_event_shows_the_kept_seats_as_taken(): void
    {
        [$org, $event] = $this->competition(capacity: 5);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3);

        Sanctum::actingAs($members[0]);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk(); // 2 accepted + 1 kept

        $this->getJson("/api/v1/events/{$event->slug}")
            ->assertOk()
            ->assertJsonPath('data.approved_count', 2)
            ->assertJsonPath('data.seats_left', 2)
            ->assertJsonPath('data.is_full', false);

        // The organization sees the same limit when editing.
        Sanctum::actingAs($org, ['*'], 'organization');
        $this->getJson('/api/v1/org/events')->assertJsonPath('data.0.edit_policy.min_capacity', 3);
    }

    public function test_an_event_whose_seats_are_all_taken_or_kept_shows_as_full(): void
    {
        [$org, $event] = $this->competition(capacity: 3);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3);

        Sanctum::actingAs($members[0]);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk(); // 2 accepted + 1 kept = 3

        $this->getJson("/api/v1/events/{$event->slug}")
            ->assertJsonPath('data.seats_left', 0)
            ->assertJsonPath('data.is_full', true);
    }

    public function test_the_kept_seat_blocks_other_people_when_the_event_is_otherwise_full(): void
    {
        // 3 seats: the team of 3 takes all of them.
        [$org, $event] = $this->competition(capacity: 3);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3);

        Sanctum::actingAs($members[0]);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        // The freed seat is kept for the team: a stranger cannot take it.
        Sanctum::actingAs(User::factory()->create());
        $this->postJson("/api/v1/events/{$event->slug}/register")
            ->assertStatus(422)
            ->assertJsonPath('message', 'This event is full.');
    }

    public function test_the_organization_cannot_accept_more_than_the_free_seats(): void
    {
        [$org, $event] = $this->competition(capacity: 4);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3);

        // One solo registration is waiting.
        $solo = User::factory()->create();
        Sanctum::actingAs($solo);
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);
        $soloRegistration = EventRegistration::where('user_id', $solo->id)->first();

        // A member leaves: 2 accepted + 1 kept = 3 of 4 seats, 1 free.
        Sanctum::actingAs($members[0]);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        // The organization takes the last free seat for the solo person...
        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/registrations/{$soloRegistration->id}/approve")->assertOk();

        // ...and a second person no longer fits.
        $another = User::factory()->create();
        EventRegistration::create(['event_id' => $event->id, 'user_id' => $another->id, 'status' => 'pending']);
        $second = EventRegistration::where('user_id', $another->id)->first();

        $this->patchJson("/api/v1/org/events/{$event->slug}/registrations/{$second->id}/approve")->assertStatus(422);
    }

    public function test_the_capacity_cannot_drop_below_accepted_plus_kept_seats(): void
    {
        [$org, $event] = $this->competition(capacity: 10);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3);

        Sanctum::actingAs($members[0]);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk(); // 2 + 1 kept

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}", ['capacity' => 2])->assertStatus(422);
        $this->patchJson("/api/v1/org/events/{$event->slug}", ['capacity' => 3])->assertOk();
    }

    // ── Joining an approved team ──────────────────────────────

    public function test_a_replacement_joins_an_approved_team_and_is_confirmed_straight_away(): void
    {
        [$org, $event] = $this->competition(capacity: 3);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3);

        Sanctum::actingAs($members[0]);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        // The leader has to switch "looking for members" on first.
        $this->openRecruiting($leader, $team);

        $replacement = User::factory()->create();
        Sanctum::actingAs($replacement);

        // The team is listed again and takes the request even though the
        // event capacity is all used: the kept seat is the team's.
        $list = $this->getJson("/api/v1/events/{$event->slug}/teams")->assertOk();
        $this->assertSame([$team->id], collect($list->json('data'))->pluck('id')->all());
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);

        $request = TeamMember::where('user_id', $replacement->id)->first();

        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => 'approve'])->assertOk();

        $this->assertSame(EventRegistration::STATUS_CONFIRMED, EventRegistration::where('user_id', $replacement->id)->value('status'));
        $this->assertSame(0, $team->fresh()->reserved_seats);
        $this->assertSame('approved', $team->fresh()->submission_status);
        $this->assertSame(3, $event->fresh()->confirmedCount());

        // The organization is told, it does not have to agree.
        $note = $org->notifications()->get()->first(fn ($n) => ($n->data['kind'] ?? null) === 'team_member_joined');
        $this->assertNotNull($note);
        $this->assertSame($replacement->name, $note->data['student_name']);
        $this->assertSame($team->name, $note->data['team_name']);
    }

    public function test_an_extra_member_beyond_the_original_size_needs_a_free_seat(): void
    {
        [$org, $event] = $this->competition(capacity: 3, max: 5);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3); // 3 of 3 seats

        $extra = User::factory()->create();
        Sanctum::actingAs($extra);

        // No kept seat and no free seat: refused at once.
        $this->postJson("/api/v1/teams/{$team->id}/join")
            ->assertStatus(422)
            ->assertJsonPath('message', 'This event is full.');

        // With a free seat and the leader's go-ahead it works.
        $event->update(['capacity' => 4]);
        $this->openRecruiting($leader, $team);
        Sanctum::actingAs($extra);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);

        $request = TeamMember::where('user_id', $extra->id)->first();
        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => 'approve'])->assertOk();

        $this->assertSame(EventRegistration::STATUS_CONFIRMED, EventRegistration::where('user_id', $extra->id)->value('status'));
    }

    public function test_the_leader_approval_is_rechecked_when_the_event_filled_up_meanwhile(): void
    {
        [$org, $event] = $this->competition(capacity: 4, max: 5);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3);

        $this->openRecruiting($leader, $team);

        $extra = User::factory()->create();
        Sanctum::actingAs($extra);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);
        $request = TeamMember::where('user_id', $extra->id)->first();

        // The last free seat goes to somebody else in the meantime.
        EventRegistration::create(['event_id' => $event->id, 'user_id' => User::factory()->create()->id, 'status' => 'confirmed']);

        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => 'approve'])->assertStatus(422);

        $this->assertSame('pending', TeamMember::find($request->id)->status);
        $this->assertSame(EventRegistration::STATUS_PENDING, EventRegistration::where('user_id', $extra->id)->value('status'));
    }

    public function test_a_full_approved_team_is_not_listed_and_cannot_be_joined(): void
    {
        [$org, $event] = $this->competition(capacity: 10, max: 3);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3);

        Sanctum::actingAs(User::factory()->create());
        $this->assertSame([], $this->getJson("/api/v1/events/{$event->slug}/teams")->json('data'));
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(422);
    }

    public function test_nobody_can_join_an_approved_team_after_registration_closed(): void
    {
        [$org, $event] = $this->competition(capacity: 10, max: 5);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3);

        $event->update(['registration_deadline' => now()->subMinute()]);

        Sanctum::actingAs(User::factory()->create());
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(422);
    }

    public function test_the_same_person_can_come_back_to_the_team_they_left(): void
    {
        [$org, $event] = $this->competition(capacity: 10, max: 5);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3);
        $this->openRecruiting($leader, $team);

        Sanctum::actingAs($members[0]);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);
    }

    // ── Below the minimum ─────────────────────────────────────

    public function test_dropping_under_the_minimum_warns_the_leader_once_and_flags_the_team(): void
    {
        [$org, $event] = $this->competition(capacity: 10, min: 3, max: 5);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3);

        Sanctum::actingAs($leader);
        $this->getJson("/api/v1/teams/{$team->id}")->assertJsonPath('data.is_below_minimum', false);

        Sanctum::actingAs($members[0]);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        $warning = fn () => $leader->notifications()->get()->filter(fn ($n) => ($n->data['kind'] ?? null) === 'team_below_minimum');

        $this->assertSame(1, $warning()->count());
        $this->assertSame($team->name, $warning()->first()->data['team_name']);
        $this->assertSame(3, $warning()->first()->data['min_team_size']);

        Sanctum::actingAs($leader);
        $this->getJson("/api/v1/teams/{$team->id}")
            ->assertJsonPath('data.is_below_minimum', true)
            ->assertJsonPath('data.submission_status', 'approved');

        // A second member leaving does not repeat the warning.
        Sanctum::actingAs($members[1]);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();
        $this->assertSame(1, $warning()->count());
    }

    public function test_leaving_while_still_at_or_above_the_minimum_gives_no_warning(): void
    {
        [$org, $event] = $this->competition(capacity: 10, min: 2, max: 5);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3);

        Sanctum::actingAs($members[0]);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        $this->assertSame(0, $leader->notifications()->get()->filter(fn ($n) => ($n->data['kind'] ?? null) === 'team_below_minimum')->count());
    }

    // ── Cancelling incomplete teams ───────────────────────────

    public function test_incomplete_teams_are_cancelled_once_registration_closed(): void
    {
        [$org, $event] = $this->competition(capacity: 10, min: 3, max: 5);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3);

        Sanctum::actingAs($members[0]);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();

        // Still open: nothing happens.
        $this->assertSame(0, IncompleteTeams::cancelAll());
        $this->assertSame('open', $team->fresh()->status);

        $event->update(['registration_deadline' => now()->subMinute()]);

        $this->assertSame(1, IncompleteTeams::cancelAll());

        $team->refresh();
        $this->assertSame('closed', $team->status);
        $this->assertSame('approved', $team->submission_status);
        $this->assertSame(0, $team->reserved_seats);

        // Cancelled, not rejected: nobody is blocked.
        foreach ([$leader, $members[1]] as $user) {
            $registration = EventRegistration::where('user_id', $user->id)->first();
            $this->assertSame(EventRegistration::STATUS_CANCELLED, $registration->status);
            $this->assertFalse(EventRegistration::isBlockedFromEvent($event->id, $user->id));
            $this->assertSame(1, $user->notifications()->get()->filter(fn ($n) => ($n->data['kind'] ?? null) === 'team_cancelled')->count());
        }

        $this->assertSame(1, $org->notifications()->get()->filter(fn ($n) => ($n->data['kind'] ?? null) === 'team_cancelled')->count());

        // Running it again changes nothing.
        $this->assertSame(0, IncompleteTeams::cancelAll());
        $this->assertSame(1, $leader->notifications()->get()->filter(fn ($n) => ($n->data['kind'] ?? null) === 'team_cancelled')->count());
    }

    public function test_complete_teams_are_left_alone_and_the_kept_seats_are_released_at_close(): void
    {
        [$org, $event] = $this->competition(capacity: 10, min: 2, max: 5);
        [$leader, $members, $team] = $this->approvedTeam($event, $org, 3);

        Sanctum::actingAs($members[0]);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk(); // 2 left = the minimum

        $this->assertSame(1, $event->fresh()->reservedSeatsCount());

        $event->update(['registration_deadline' => now()->subMinute()]);

        $this->assertSame(0, IncompleteTeams::cancelAll());
        $this->assertSame('open', $team->fresh()->status);
        // Registration closed: the kept seat no longer counts.
        $this->assertSame(0, $event->fresh()->reservedSeatsCount());
    }

    public function test_the_artisan_command_runs(): void
    {
        $this->artisan('teams:cancel-incomplete')->expectsOutput('Cancelled 0 incomplete team(s).')->assertSuccessful();
    }

    // ── Helpers ───────────────────────────────────────────────

    private function openRecruiting(User $leader, Team $team): void
    {
        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/recruiting", ['is_recruiting' => true])->assertOk();
    }

    private function competition(?int $capacity = null, int $min = 2, int $max = 4): array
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
            'capacity' => $capacity, 'location' => 'Amman',
            'registration_start_date' => now()->subDays(2),
            'registration_deadline' => now()->addDays(5),
            'start_date' => now()->addDays(10),
            'end_date' => now()->addDays(11),
        ]);
        Competition::create(['id' => $event->id, 'participation_type' => 'both', 'min_team_size' => $min, 'max_team_size' => $max]);

        return [$org, $event];
    }

    /**
     * A team of $size people (leader + the rest) that the organization
     * already approved.
     *
     * @return array{0: User, 1: array<int, User>, 2: Team}
     */
    private function approvedTeam(Event $event, Organization $org, int $size): array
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

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")->assertOk();

        return [$leader, $members, $team->refresh()];
    }
}