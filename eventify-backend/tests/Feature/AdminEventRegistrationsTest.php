<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminEventRegistrationsTest extends TestCase
{
    use RefreshDatabase;

    // -- Tabs of the review page -----------------------------------

    public function test_the_tabs_count_real_events_whatever_the_filter(): void
    {
        $this->actAsAdmin();
        $org = $this->makeOrganization();

        $this->makeEvent($org, Event::STATUS_PENDING_REVIEW);
        $this->makeEvent($org, Event::STATUS_PENDING_REVIEW);
        $this->makeEvent($org, Event::STATUS_PUBLISHED);
        $this->makeEvent($org, Event::STATUS_COMPLETED);
        $this->makeEvent($org, Event::STATUS_REJECTED);
        $this->makeEvent($org, Event::STATUS_DRAFT);
        $this->makeEvent($org, Event::STATUS_CANCELLED);

        foreach (['', '?status=approved', '?status=rejected', '?status=all'] as $query) {
            $this->getJson('/api/v1/admin/events' . $query)
                ->assertOk()
                ->assertJsonPath('meta.counts.pending_review', 2)
                ->assertJsonPath('meta.counts.approved', 2)
                ->assertJsonPath('meta.counts.rejected', 1);
        }
    }

    public function test_the_approved_tab_lists_published_and_completed_events(): void
    {
        $this->actAsAdmin();
        $org = $this->makeOrganization();
        $this->makeEvent($org, Event::STATUS_PUBLISHED);
        $this->makeEvent($org, Event::STATUS_COMPLETED);
        $this->makeEvent($org, Event::STATUS_PENDING_REVIEW);
        $this->makeEvent($org, Event::STATUS_DRAFT);

        $statuses = collect($this->getJson('/api/v1/admin/events?status=approved')->assertOk()->json('data'))
            ->pluck('status')->sort()->values()->all();

        $this->assertSame(['completed', 'published'], $statuses);
    }

    public function test_the_default_tab_is_still_pending_review(): void
    {
        $this->actAsAdmin();
        $org = $this->makeOrganization();
        $waiting = $this->makeEvent($org, Event::STATUS_PENDING_REVIEW);
        $this->makeEvent($org, Event::STATUS_PUBLISHED);

        $response = $this->getJson('/api/v1/admin/events')->assertOk();

        $this->assertCount(1, $response->json('data'));
        $response->assertJsonPath('data.0.slug', $waiting->slug);
    }

    // -- The registrations of one event ----------------------------

    public function test_individuals_and_teams_are_one_row_each_with_the_cards(): void
    {
        $this->actAsAdmin();
        $event = $this->makeEvent($this->makeOrganization(), Event::STATUS_PUBLISHED);

        $this->register($event, 'Solo Confirmed', EventRegistration::STATUS_CONFIRMED);
        $this->register($event, 'Solo Pending', EventRegistration::STATUS_PENDING);
        $this->register($event, 'Solo Rejected', EventRegistration::STATUS_REJECTED);

        $leader = $this->makeUser('Sara Haddad', 'sara@example.com');
        $team = $this->makeTeam($event, $leader, 'Code Crafters', 'approved');
        $this->addMember($team, $leader, 'leader');
        foreach (range(1, 3) as $i) {
            $member = $this->makeUser("Member {$i}");
            $this->addMember($team, $member);
            // Each member also has a registration row: it must not show as a person.
            $this->register($event, null, EventRegistration::STATUS_CONFIRMED, $member, $team->id);
        }

        $response = $this->getJson("/api/v1/admin/events/{$event->slug}/registrations")->assertOk();

        $this->assertCount(4, $response->json('data'));
        $response->assertJsonPath('meta.total', 4)
            ->assertJsonPath('meta.summary.total', 4)
            ->assertJsonPath('meta.summary.confirmed', 2)
            ->assertJsonPath('meta.summary.pending', 1)
            ->assertJsonPath('meta.summary.rejected', 1);

        $teamRow = collect($response->json('data'))->firstWhere('type', 'team');
        $this->assertSame('Code Crafters', $teamRow['name']);
        $this->assertSame('sara@example.com', $teamRow['email']);
        $this->assertSame(4, $teamRow['members_count']);
        $this->assertSame('confirmed', $teamRow['status']);

        $solo = collect($response->json('data'))->firstWhere('name', 'Solo Pending');
        $this->assertSame('individual', $solo['type']);
        $this->assertNull($solo['members_count']);
    }

    public function test_a_team_takes_the_status_of_its_own_decision(): void
    {
        $this->actAsAdmin();
        $event = $this->makeEvent($this->makeOrganization(), Event::STATUS_PUBLISHED);

        $this->makeTeam($event, $this->makeUser(), 'Waiting Team', 'submitted');
        $this->makeTeam($event, $this->makeUser(), 'Accepted Team', 'approved');
        $this->makeTeam($event, $this->makeUser(), 'Refused Team', 'rejected');

        $rows = collect($this->getJson("/api/v1/admin/events/{$event->slug}/registrations")->assertOk()->json('data'))
            ->pluck('status', 'name');

        $this->assertSame('pending', $rows['Waiting Team']);
        $this->assertSame('confirmed', $rows['Accepted Team']);
        $this->assertSame('rejected', $rows['Refused Team']);
    }

    public function test_cancelled_registrations_and_unsubmitted_or_closed_teams_are_left_out(): void
    {
        $this->actAsAdmin();
        $event = $this->makeEvent($this->makeOrganization(), Event::STATUS_PUBLISHED);

        $this->register($event, 'Solo Cancelled', EventRegistration::STATUS_CANCELLED);
        $this->register($event, 'Solo Real', EventRegistration::STATUS_CONFIRMED);
        $this->makeTeam($event, $this->makeUser(), 'Draft Team', 'draft');
        $this->makeTeam($event, $this->makeUser(), 'Closed Team', 'approved', 'closed');

        $response = $this->getJson("/api/v1/admin/events/{$event->slug}/registrations")->assertOk();

        $this->assertSame(['Solo Real'], collect($response->json('data'))->pluck('name')->all());
        $response->assertJsonPath('meta.summary.total', 1);
    }

    public function test_the_status_filter_and_search_narrow_the_list_but_not_the_cards(): void
    {
        $this->actAsAdmin();
        $event = $this->makeEvent($this->makeOrganization(), Event::STATUS_PUBLISHED);

        $this->register($event, 'Layla One', EventRegistration::STATUS_CONFIRMED);
        $this->register($event, 'Omar Two', EventRegistration::STATUS_PENDING);
        $this->register($event, 'Omar Three', EventRegistration::STATUS_REJECTED);

        $this->getJson("/api/v1/admin/events/{$event->slug}/registrations?status=pending")
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.name', 'Omar Two')
            ->assertJsonPath('meta.summary.total', 3);

        $this->getJson("/api/v1/admin/events/{$event->slug}/registrations?search=omar")
            ->assertOk()
            ->assertJsonPath('meta.total', 2);

        $this->getJson("/api/v1/admin/events/{$event->slug}/registrations?status=cancelled")
            ->assertStatus(422);
    }

    public function test_the_list_is_newest_first_and_paged_by_15(): void
    {
        $this->actAsAdmin();
        $event = $this->makeEvent($this->makeOrganization(), Event::STATUS_PUBLISHED);

        foreach (range(1, 17) as $i) {
            $this->register($event, "Person {$i}", EventRegistration::STATUS_CONFIRMED, null, null, now()->subMinutes(100 - $i));
        }

        $response = $this->getJson("/api/v1/admin/events/{$event->slug}/registrations")->assertOk();

        $this->assertCount(15, $response->json('data'));
        $response->assertJsonPath('meta.total', 17)
            ->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('data.0.name', 'Person 17');
    }

    public function test_registrations_belong_to_their_own_event_only(): void
    {
        $this->actAsAdmin();
        $org = $this->makeOrganization();
        $mine = $this->makeEvent($org, Event::STATUS_PUBLISHED);
        $other = $this->makeEvent($org, Event::STATUS_PUBLISHED);

        $this->register($mine, 'Mine', EventRegistration::STATUS_CONFIRMED);
        $this->register($other, 'Not Mine', EventRegistration::STATUS_CONFIRMED);

        $names = collect($this->getJson("/api/v1/admin/events/{$mine->slug}/registrations")->json('data'))->pluck('name')->all();

        $this->assertSame(['Mine'], $names);
    }

    public function test_a_completed_event_still_shows_its_registrations(): void
    {
        $this->actAsAdmin();
        $event = $this->makeEvent($this->makeOrganization(), Event::STATUS_COMPLETED);
        $this->register($event, 'Someone', EventRegistration::STATUS_CONFIRMED);

        $this->getJson("/api/v1/admin/events/{$event->slug}/registrations")
            ->assertOk()
            ->assertJsonPath('meta.total', 1);
    }

    public function test_an_event_that_is_not_published_or_completed_has_no_registrations_page(): void
    {
        $this->actAsAdmin();
        $org = $this->makeOrganization();

        foreach ([Event::STATUS_DRAFT, Event::STATUS_PENDING_REVIEW, Event::STATUS_REJECTED, Event::STATUS_CANCELLED] as $status) {
            $event = $this->makeEvent($org, $status);
            $this->getJson("/api/v1/admin/events/{$event->slug}/registrations")->assertStatus(404);
        }
    }

    public function test_only_admins_can_see_registrations(): void
    {
        $event = $this->makeEvent($this->makeOrganization(), Event::STATUS_PUBLISHED);

        $this->getJson("/api/v1/admin/events/{$event->slug}/registrations")->assertStatus(401);

        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_USER]));
        $this->getJson("/api/v1/admin/events/{$event->slug}/registrations")->assertStatus(403);
    }

    // -- Helpers ---------------------------------------------------

    private function actAsAdmin(): User
    {
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
        Sanctum::actingAs($admin);

        return $admin;
    }

    private function makeUser(?string $name = null, ?string $email = null): User
    {
        return User::factory()->create(array_filter([
            'name' => $name,
            'email' => $email,
            'role' => User::ROLE_USER,
        ]));
    }

    private function makeOrganization(): Organization
    {
        return Organization::create([
            'name' => 'Org ' . Str::random(4),
            'slug' => 'org-' . Str::lower(Str::random(8)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'type' => Organization::TYPE_COMPANY,
            'status' => Organization::STATUS_APPROVED,
        ]);
    }

    private function makeEvent(Organization $org, string $status): Event
    {
        $title = 'Event ' . Str::random(6);

        return Event::create([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test event.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => $status,
        ]);
    }

    private function register(
        Event $event,
        ?string $name,
        string $status,
        ?User $user = null,
        ?int $teamId = null,
        $registeredAt = null,
    ): EventRegistration {
        $user ??= $this->makeUser($name);

        return EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => $user->id,
            'team_id' => $teamId,
            'status' => $status,
            'registered_at' => $registeredAt ?? now(),
        ]);
    }

    private function makeTeam(Event $event, User $leader, string $name, string $submission, string $status = 'open'): \App\Models\Team
    {
        return \App\Models\Team::create([
            'event_id' => $event->id,
            'created_by' => $leader->id,
            'name' => $name,
            'max_members' => 5,
            'status' => $status,
            'submission_status' => $submission,
            'submitted_at' => $submission === 'draft' ? null : now(),
        ]);
    }

    private function addMember(\App\Models\Team $team, User $user, string $role = 'member'): void
    {
        DB::table('team_members')->insert([
            'team_id' => $team->id,
            'user_id' => $user->id,
            'role' => $role,
            'status' => 'approved',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}