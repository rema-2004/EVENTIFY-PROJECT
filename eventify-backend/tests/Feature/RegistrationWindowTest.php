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

class RegistrationWindowTest extends TestCase
{
    use RefreshDatabase;

    // ── Window ────────────────────────────────────────────────

    public function test_registration_has_not_started_before_the_start_date(): void
    {
        $event = $this->event(['registration_start_date' => now()->addDay()]);

        $this->assertSame('not_started', $event->registrationStatus());

        Sanctum::actingAs(User::factory()->create());
        $this->postJson("/api/v1/events/{$event->slug}/register")
            ->assertStatus(422)
            ->assertJsonPath('message', 'Registration has not started yet.');
    }

    public function test_registration_is_open_inside_the_window(): void
    {
        $event = $this->event(['registration_deadline' => now()->addDays(3)]);

        $this->assertSame('open', $event->registrationStatus());

        Sanctum::actingAs(User::factory()->create());
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);

        $this->getJson("/api/v1/events/{$event->slug}")
            ->assertJsonPath('data.registration_status', 'open')
            ->assertJsonPath('data.is_registration_open', true);
    }

    public function test_registration_closes_at_the_deadline(): void
    {
        $event = $this->event(['registration_deadline' => now()->subHour()]);

        $this->assertSame('closed', $event->registrationStatus());

        Sanctum::actingAs(User::factory()->create());
        $this->postJson("/api/v1/events/{$event->slug}/register")
            ->assertStatus(422)
            ->assertJsonPath('message', 'Registration is closed for this event.');
    }

    public function test_without_a_deadline_registration_closes_when_the_event_starts(): void
    {
        $open = $this->event(['registration_deadline' => null, 'start_date' => now()->addDay()]);
        $closed = $this->event(['registration_deadline' => null, 'start_date' => now()->subMinute()]);

        $this->assertSame('open', $open->registrationStatus());
        $this->assertSame('closed', $closed->registrationStatus());
    }

    public function test_an_unpublished_event_has_no_registration_status(): void
    {
        $event = $this->event(['status' => Event::STATUS_DRAFT]);

        $this->assertNull($event->registrationStatus());
    }

    public function test_the_registration_open_scope_follows_the_same_rules(): void
    {
        $open = $this->event(['registration_deadline' => now()->addDay()]);
        $this->event(['registration_start_date' => now()->addDay()]);
        $this->event(['registration_deadline' => now()->subDay()]);
        $this->event(['registration_deadline' => null, 'start_date' => now()->subDay()]);

        $this->assertSame([$open->id], Event::registrationOpen()->pluck('id')->all());
    }

    // ── Withdrawal ────────────────────────────────────────────

    public function test_nobody_can_withdraw_after_registration_closed(): void
    {
        $event = $this->event(['registration_deadline' => now()->addDay()]);
        $student = User::factory()->create();
        EventRegistration::create([
            'event_id' => $event->id, 'user_id' => $student->id,
            'status' => EventRegistration::STATUS_PENDING,
        ]);

        $event->update(['registration_deadline' => now()->subMinute()]);

        Sanctum::actingAs($student);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")
            ->assertStatus(422)
            ->assertJsonPath('message', 'Registration is closed, so you can no longer withdraw.');

        $this->assertSame('pending', EventRegistration::first()->status);
    }

    public function test_a_student_can_still_withdraw_while_registration_is_open(): void
    {
        $event = $this->event(['registration_deadline' => now()->addDay()]);
        $student = User::factory()->create();

        Sanctum::actingAs($student);
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);
        $this->deleteJson("/api/v1/events/{$event->slug}/register")->assertOk();
    }

    public function test_a_join_request_cannot_be_cancelled_after_registration_closed(): void
    {
        $event = $this->event(['type' => Event::TYPE_COMPETITION, 'registration_deadline' => now()->addDay()]);
        Competition::create(['id' => $event->id, 'participation_type' => 'team', 'min_team_size' => 2, 'max_team_size' => 4]);

        $leader = User::factory()->create();
        $member = User::factory()->create();

        Sanctum::actingAs($leader);
        $teamId = $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => 'Alpha', 'max_members' => 4])
            ->assertStatus(201)->json('data.id');

        Sanctum::actingAs($member);
        $this->postJson("/api/v1/teams/{$teamId}/join")->assertStatus(201);

        $event->update(['registration_deadline' => now()->subMinute()]);

        $this->deleteJson("/api/v1/teams/{$teamId}/join")
            ->assertStatus(422)
            ->assertJsonPath('message', 'Registration is closed, so you can no longer withdraw.');

        $this->assertSame(
            TeamMember::STATUS_PENDING,
            TeamMember::where('team_id', $teamId)->where('user_id', $member->id)->value('status')
        );
    }

    public function test_the_organization_can_still_review_after_registration_closed(): void
    {
        $event = $this->event(['registration_deadline' => now()->subDay()]);
        $student = User::factory()->create();
        $registration = EventRegistration::create([
            'event_id' => $event->id, 'user_id' => $student->id,
            'status' => EventRegistration::STATUS_PENDING,
        ]);

        Sanctum::actingAs($event->organization, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}/registrations/{$registration->id}/approve")->assertOk();
    }

    // ── registration_start_date on create / edit ──────────────

    public function test_every_event_type_needs_a_registration_start_date_to_be_submitted(): void
    {
        Sanctum::actingAs($this->org(), ['*'], 'organization');

        foreach (['workshop', 'event', 'course', 'competition'] as $type) {
            $this->postJson('/api/v1/org/events', $this->submitPayload(['type' => $type, 'registration_start_date' => null]))
                ->assertStatus(422)
                ->assertJsonValidationErrors(['registration_start_date'], 'errors');
        }
    }

    public function test_a_draft_can_be_saved_without_a_registration_start_date(): void
    {
        Sanctum::actingAs($this->org(), ['*'], 'organization');

        $this->postJson('/api/v1/org/events', [
            'title' => 'Draft', 'type' => 'workshop', 'description' => 'x', 'action' => 'draft',
        ])->assertStatus(201)->assertJsonPath('data.registration_start_date', null);
    }

    public function test_the_dates_must_follow_the_right_order(): void
    {
        Sanctum::actingAs($this->org(), ['*'], 'organization');

        // Opens after the deadline.
        $this->postJson('/api/v1/org/events', $this->submitPayload([
            'registration_start_date' => '2027-01-08', 'registration_deadline' => '2027-01-05',
        ]))->assertStatus(422)->assertJsonValidationErrors(['registration_start_date'], 'errors');

        // Opens after the event starts.
        $this->postJson('/api/v1/org/events', $this->submitPayload([
            'registration_start_date' => '2027-01-12', 'registration_deadline' => null,
        ]))->assertStatus(422)->assertJsonValidationErrors(['registration_start_date'], 'errors');
    }

    public function test_a_valid_submission_stores_the_registration_start_date(): void
    {
        Sanctum::actingAs($this->org(), ['*'], 'organization');

        $this->postJson('/api/v1/org/events', $this->submitPayload([
            'registration_start_date' => '2027-01-01 09:30:00',
        ]))->assertStatus(201)
            ->assertJsonPath('data.status', 'pending_review')
            ->assertJsonPath('data.registration_status', null);

        $this->assertSame('2027-01-01 09:30:00', Event::first()->registration_start_date->format('Y-m-d H:i:s'));
    }

    public function test_the_registration_start_date_cannot_be_removed_from_a_published_event(): void
    {
        $event = $this->event();

        Sanctum::actingAs($event->organization, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}", ['registration_start_date' => null])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['registration_start_date'], 'errors');
    }

    public function test_the_registration_start_date_cannot_move_later_once_students_registered(): void
    {
        $event = $this->event(['registration_start_date' => '2020-01-05 00:00:00']);
        EventRegistration::create([
            'event_id' => $event->id, 'user_id' => User::factory()->create()->id,
            'status' => EventRegistration::STATUS_PENDING,
        ]);

        Sanctum::actingAs($event->organization, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}", ['registration_start_date' => '2020-01-09'])
            ->assertStatus(422);

        $this->patchJson("/api/v1/org/events/{$event->slug}", ['registration_start_date' => '2020-01-02'])
            ->assertOk();
    }

    public function test_the_policy_itself_refuses_to_remove_the_registration_start_date(): void
    {
        $event = $this->event(['registration_start_date' => '2020-01-05 00:00:00']);
        EventRegistration::create([
            'event_id' => $event->id, 'user_id' => User::factory()->create()->id,
            'status' => EventRegistration::STATUS_PENDING,
        ]);

        $errors = \App\Support\EventEditPolicy::violations($event, ['registration_start_date' => null]);

        $this->assertArrayHasKey('registration_start_date', $errors);
    }

    public function test_the_registration_start_date_can_move_freely_when_nobody_registered(): void
    {
        $event = $this->event(['registration_start_date' => '2020-01-05 00:00:00']);

        Sanctum::actingAs($event->organization, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}", ['registration_start_date' => '2020-01-09'])
            ->assertOk();
    }

    public function test_a_plain_date_keeps_the_stored_time(): void
    {
        $event = $this->event([
            'start_date' => '2027-02-10 21:00:00',
            'end_date' => '2027-02-10 23:00:00',
            'registration_deadline' => '2027-02-09 18:30:00',
        ]);

        Sanctum::actingAs($event->organization, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}", [
            'start_date' => '2027-02-12', 'end_date' => '2027-02-12', 'registration_deadline' => '2027-02-11',
        ])->assertOk();

        $fresh = $event->fresh();
        $this->assertSame('2027-02-12 21:00:00', $fresh->start_date->format('Y-m-d H:i:s'));
        $this->assertSame('2027-02-12 23:00:00', $fresh->end_date->format('Y-m-d H:i:s'));
        $this->assertSame('2027-02-11 18:30:00', $fresh->registration_deadline->format('Y-m-d H:i:s'));
    }

    public function test_a_date_sent_with_a_time_is_stored_as_sent(): void
    {
        $event = $this->event(['start_date' => '2027-02-10 21:00:00', 'end_date' => '2027-02-11 23:00:00']);

        Sanctum::actingAs($event->organization, ['*'], 'organization');
        $this->patchJson("/api/v1/org/events/{$event->slug}", ['start_date' => '2027-02-10 08:15:00'])->assertOk();

        $this->assertSame('2027-02-10 08:15:00', $event->fresh()->start_date->format('Y-m-d H:i:s'));
    }

    // ── Organization list: counters, applicants, filters ──────

    public function test_the_list_returns_the_counters_for_every_tab(): void
    {
        $org = $this->org();
        $this->event(['organization_id' => $org->id, 'status' => Event::STATUS_DRAFT]);
        $this->event(['organization_id' => $org->id, 'status' => Event::STATUS_DRAFT]);
        $this->event(['organization_id' => $org->id, 'status' => Event::STATUS_PENDING_REVIEW]);
        $this->event(['organization_id' => $org->id, 'status' => Event::STATUS_REJECTED]);
        $this->event(['organization_id' => $org->id, 'start_date' => now()->addDays(3), 'end_date' => now()->addDays(4)]);
        $this->event(['organization_id' => $org->id, 'start_date' => now()->subDay(), 'end_date' => now()->addDay()]);
        $this->event(['organization_id' => $org->id, 'start_date' => now()->subDays(5), 'end_date' => now()->subDays(4)]);
        // Someone else's event is never counted.
        $this->event(['status' => Event::STATUS_DRAFT]);

        Sanctum::actingAs($org, ['*'], 'organization');

        // The counters ignore the tab that is open.
        $counts = $this->getJson('/api/v1/org/events?status=draft')
            ->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->json('meta.counts');

        $this->assertSame(
            ['all' => 7, 'draft' => 2, 'live' => 1, 'upcoming' => 1, 'pending' => 1, 'ended' => 1, 'rejected' => 1],
            $counts
        );
    }

    public function test_the_draft_and_rejected_tabs_filter_the_list(): void
    {
        $org = $this->org();
        $draft = $this->event(['organization_id' => $org->id, 'status' => Event::STATUS_DRAFT]);
        $rejected = $this->event(['organization_id' => $org->id, 'status' => Event::STATUS_REJECTED]);
        $this->event(['organization_id' => $org->id]);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->assertSame([$draft->id], collect($this->getJson('/api/v1/org/events?status=draft')->json('data'))->pluck('id')->all());
        $this->assertSame([$rejected->id], collect($this->getJson('/api/v1/org/events?status=rejected')->json('data'))->pluck('id')->all());
    }

    public function test_cancelled_events_disappear_from_the_list_and_the_counters(): void
    {
        $org = $this->org();
        $this->event(['organization_id' => $org->id]);
        $this->event(['organization_id' => $org->id, 'status' => Event::STATUS_CANCELLED]);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->getJson('/api/v1/org/events')
            ->assertJsonPath('meta.total', 1)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.counts.all', 1);
    }

    public function test_every_event_shows_how_many_people_applied(): void
    {
        $event = $this->event();

        foreach ([
            EventRegistration::STATUS_PENDING,
            EventRegistration::STATUS_PENDING,
            EventRegistration::STATUS_CONFIRMED,
            EventRegistration::STATUS_REJECTED,
            EventRegistration::STATUS_CANCELLED, // withdrew: not counted
        ] as $status) {
            EventRegistration::create([
                'event_id' => $event->id, 'user_id' => User::factory()->create()->id, 'status' => $status,
            ]);
        }

        Sanctum::actingAs($event->organization, ['*'], 'organization');

        $this->getJson('/api/v1/org/events')
            ->assertOk()
            ->assertJsonPath('data.0.applicants', ['total' => 4, 'pending' => 2, 'approved' => 1, 'rejected' => 1])
            ->assertJsonPath('data.0.teams_count', null);
    }

    public function test_a_competition_shows_how_many_teams_reached_the_organization(): void
    {
        $event = $this->event(['type' => Event::TYPE_COMPETITION]);
        Competition::create(['id' => $event->id, 'participation_type' => 'team', 'min_team_size' => 2, 'max_team_size' => 4]);

        foreach ([Team::SUBMISSION_DRAFT, Team::SUBMISSION_SUBMITTED, Team::SUBMISSION_APPROVED, Team::SUBMISSION_REJECTED] as $submission) {
            Team::create([
                'event_id' => $event->id,
                'name' => 'Team ' . Str::random(4),
                'max_members' => 4,
                'created_by' => User::factory()->create()->id,
                'submission_status' => $submission,
            ]);
        }

        Sanctum::actingAs($event->organization, ['*'], 'organization');

        $this->getJson('/api/v1/org/events')->assertJsonPath('data.0.teams_count', 3);
    }

    // ── Helpers ───────────────────────────────────────────────

    private function org(): Organization
    {
        return Organization::create([
            'name' => 'Org ' . Str::random(4),
            'slug' => 'org-' . Str::lower(Str::random(6)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);
    }

    /** A published event whose registration is open now. */
    private function event(array $overrides = []): Event
    {
        $organizationId = $overrides['organization_id'] ?? $this->org()->id;
        unset($overrides['organization_id']);
        $title = 'Event ' . Str::random(6);

        return Event::create(array_merge([
            'organization_id' => $organizationId,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'Test.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_PUBLISHED,
            'location' => 'Amman',
            'registration_start_date' => now()->subDays(2),
            'registration_deadline' => now()->addDays(5),
            'start_date' => now()->addDays(10),
            'end_date' => now()->addDays(11),
            'capacity' => 100,
        ], $overrides));
    }

    private function submitPayload(array $overrides = []): array
    {
        return array_merge([
            'title' => 'Submitted event',
            'type' => 'workshop',
            'description' => 'x',
            'location' => 'Amman',
            'start_date' => '2027-01-10',
            'end_date' => '2027-01-11',
            'registration_start_date' => '2027-01-01',
            'registration_deadline' => '2027-01-09',
            'capacity' => 100,
            'participation_type' => 'solo',
            'action' => 'submit',
        ], $overrides);
    }
}