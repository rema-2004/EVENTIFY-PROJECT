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

class EventCapacityTest extends TestCase
{
    use RefreshDatabase;

    // ── Create / show ─────────────────────────────────────────

    public function test_an_event_can_be_created_with_a_capacity_and_shows_its_seats(): void
    {
        $org = $this->org();
        Sanctum::actingAs($org, ['*'], 'organization');

        $response = $this->postJson('/api/v1/org/events', [
            'title' => 'Workshop', 'type' => 'workshop', 'description' => 'x',
            'action' => 'draft', 'capacity' => 30,
        ])->assertStatus(201);

        $response->assertJsonPath('data.capacity', 30)
            ->assertJsonPath('data.approved_count', 0)
            ->assertJsonPath('data.seats_left', 30)
            ->assertJsonPath('data.is_full', false);
    }

    public function test_an_event_without_a_capacity_has_no_limit(): void
    {
        $event = $this->event($this->org(), null);

        Sanctum::actingAs($event->organization, ['*'], 'organization');
        $this->getJson("/api/v1/org/events/{$event->slug}")->assertOk()
            ->assertJsonPath('data.capacity', null)
            ->assertJsonPath('data.seats_left', null)
            ->assertJsonPath('data.is_full', false);
    }

    public function test_a_bad_capacity_is_refused(): void
    {
        Sanctum::actingAs($this->org(), ['*'], 'organization');

        foreach ([0, -5, 'many', 100001] as $bad) {
            $this->postJson('/api/v1/org/events', [
                'title' => 'W', 'type' => 'workshop', 'description' => 'x', 'action' => 'draft', 'capacity' => $bad,
            ])->assertStatus(422)->assertJsonValidationErrors(['capacity'], 'errors');
        }
    }

    // ── Seats are taken by accepted people only ───────────────

    public function test_pending_registrations_do_not_take_a_seat_but_approving_stops_at_the_capacity(): void
    {
        $org = $this->org();
        $event = $this->event($org, 1);
        [$a, $b] = [User::factory()->create(), User::factory()->create()];

        // Both can register: nobody is accepted yet.
        Sanctum::actingAs($a);
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);
        Sanctum::actingAs($b);
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);

        $first = EventRegistration::where('user_id', $a->id)->first();
        $second = EventRegistration::where('user_id', $b->id)->first();

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/registrations/{$first->id}/approve")->assertOk();

        // The only seat is taken.
        $this->patchJson("/api/v1/org/events/{$event->slug}/registrations/{$second->id}/approve")
            ->assertStatus(422)
            ->assertJsonPath('message', 'This event is full. Raise the capacity before approving more people.');
        $this->assertSame(EventRegistration::STATUS_PENDING, $second->fresh()->status);

        $this->getJson("/api/v1/org/events/{$event->slug}")
            ->assertJsonPath('data.is_full', true)
            ->assertJsonPath('data.seats_left', 0)
            ->assertJsonPath('data.approved_count', 1);

        // Raising the capacity lets the organization accept more.
        $this->patchJson("/api/v1/org/events/{$event->slug}", ['capacity' => 2])->assertOk();
        $this->patchJson("/api/v1/org/events/{$event->slug}/registrations/{$second->id}/approve")->assertOk();
    }

    public function test_a_full_event_refuses_new_registrations_and_a_freed_seat_reopens_it(): void
    {
        $org = $this->org();
        $event = $this->event($org, 1);
        $taken = User::factory()->create();
        $late = User::factory()->create();

        $registration = EventRegistration::create([
            'event_id' => $event->id, 'user_id' => $taken->id,
            'status' => EventRegistration::STATUS_CONFIRMED, 'registered_at' => now(),
        ]);

        Sanctum::actingAs($late);
        $this->postJson("/api/v1/events/{$event->slug}/register")
            ->assertStatus(422)->assertJsonPath('message', 'This event is full.');

        $registration->update(['status' => EventRegistration::STATUS_CANCELLED]);

        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);
    }

    // ── Changing the capacity ─────────────────────────────────

    public function test_the_capacity_cannot_go_below_the_accepted_people_or_be_removed(): void
    {
        $org = $this->org();
        $event = $this->event($org, 5);

        foreach (range(1, 3) as $i) {
            EventRegistration::create([
                'event_id' => $event->id, 'user_id' => User::factory()->create()->id,
                'status' => EventRegistration::STATUS_CONFIRMED, 'registered_at' => now(),
            ]);
        }

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->getJson("/api/v1/org/events/{$event->slug}")->assertJsonPath('data.edit_policy.min_capacity', 3);

        $this->patchJson("/api/v1/org/events/{$event->slug}", ['capacity' => 2])
            ->assertStatus(422)->assertJsonValidationErrors(['capacity'], 'errors');
        $this->assertSame(5, $event->fresh()->capacity);

        $this->patchJson("/api/v1/org/events/{$event->slug}", ['capacity' => 3])->assertOk()
            ->assertJsonPath('data.is_full', true);

        // The capacity is required once the event is published: it cannot be removed.
        $this->patchJson("/api/v1/org/events/{$event->slug}", ['capacity' => null])
            ->assertStatus(422)->assertJsonValidationErrors(['capacity'], 'errors');
        $this->assertSame(3, $event->fresh()->capacity);
    }

    // ── Teams ─────────────────────────────────────────────────

    public function test_a_team_is_accepted_whole_or_not_at_all(): void
    {
        $org = $this->org();
        $event = $this->competition($org, 1);   // one seat, a team of two
        [$leader, , $team] = $this->submittedTeam($event);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")
            ->assertStatus(422)
            ->assertJsonPath('message', 'Not enough seats: this team has 2 members to accept but only 1 seats are left.');

        $this->assertSame(Team::SUBMISSION_SUBMITTED, $team->fresh()->submission_status);
        $this->assertSame(0, EventRegistration::where('event_id', $event->id)->where('status', 'confirmed')->count());

        $this->patchJson("/api/v1/org/events/{$event->slug}", ['capacity' => 2])->assertOk();
        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")->assertOk();
        $this->assertSame(2, EventRegistration::where('event_id', $event->id)->where('status', 'confirmed')->count());
    }

    public function test_nobody_can_start_or_join_a_team_when_the_event_is_full(): void
    {
        $org = $this->org();
        $event = $this->competition($org, 1);
        [$leader, , $team] = $this->submittedTeam($event);
        // Make the event full by accepting a solo person elsewhere.
        EventRegistration::where('event_id', $event->id)->update(['status' => EventRegistration::STATUS_CANCELLED]);
        EventRegistration::create([
            'event_id' => $event->id, 'user_id' => User::factory()->create()->id,
            'status' => EventRegistration::STATUS_CONFIRMED, 'registered_at' => now(),
        ]);

        $newcomer = User::factory()->create();
        Sanctum::actingAs($newcomer);

        $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => 'Beta', 'max_members' => 3])
            ->assertStatus(422)->assertJsonPath('message', 'This event is full.');
        $this->postJson("/api/v1/teams/{$team->id}/join")
            ->assertStatus(422)->assertJsonPath('message', 'This event is full.');
    }

    // ── Helpers ───────────────────────────────────────────────

    private function org(): Organization
    {
        return Organization::create([
            'name' => 'Org ' . Str::random(5),
            'slug' => 'org-' . Str::lower(Str::random(6)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);
    }

    private function event(Organization $org, ?int $capacity): Event
    {
        $title = 'Event ' . Str::random(6);

        return Event::create([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'Test.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_PUBLISHED,
            'location' => 'Amman',
            'start_date' => now()->addDays(10),
            'registration_start_date' => '2020-01-01',
            'end_date' => now()->addDays(11),
            'capacity' => $capacity,
        ]);
    }

    private function competition(Organization $org, ?int $capacity): Event
    {
        $event = $this->event($org, $capacity);
        $event->update(['type' => Event::TYPE_COMPETITION]);
        Competition::create(['id' => $event->id, 'participation_type' => 'both', 'min_team_size' => 2, 'max_team_size' => 4]);

        return $event;
    }

    /** @return array{0: User, 1: User, 2: Team} leader, member, submitted team of two */
    private function submittedTeam(Event $event): array
    {
        $leader = User::factory()->create();
        $member = User::factory()->create();

        Sanctum::actingAs($leader);
        $team = Team::find(
            $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => 'Alpha', 'max_members' => 4])
                ->assertStatus(201)->json('data.id')
        );

        Sanctum::actingAs($member);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);
        $request = TeamMember::where('team_id', $team->id)->where('user_id', $member->id)->first();

        Sanctum::actingAs($leader);
        $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => 'approve'])->assertOk();
        $this->postJson("/api/v1/teams/{$team->id}/submit")->assertOk();

        return [$leader, $member, $team];
    }
}