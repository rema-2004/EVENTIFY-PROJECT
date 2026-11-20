<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Competition;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * What an organization may change on a published event, depending on
 * whether students already registered.
 */
class EventEditPolicyTest extends TestCase
{
    use RefreshDatabase;

    private Organization $org;

    protected function setUp(): void
    {
        parent::setUp();

        $this->org = Organization::create([
            'name' => 'Test Organization',
            'slug' => 'test-organization',
            'email' => 'org@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);

        Sanctum::actingAs($this->org, ['*'], 'organization');
    }

    private function published(string $when = 'upcoming', array $overrides = []): Event
    {
        $dates = match ($when) {
            'live' => [now()->subDay()->toDateString(), now()->addDays(3)->toDateString()],
            'ended' => [now()->subDays(5)->toDateString(), now()->subDays(2)->toDateString()],
            default => [now()->addDays(10)->toDateString(), now()->addDays(12)->toDateString()],
        };

        $title = $overrides['title'] ?? 'Event ' . Str::random(6);

        return Event::create(array_merge([
            'organization_id' => $this->org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test event.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_PUBLISHED,
            'location' => 'Amman',
            'start_date' => $dates[0],
            'registration_start_date' => '2020-01-01',
            'end_date' => $dates[1],
            'registration_deadline' => $dates[0],
            'capacity' => 100,
        ], $overrides));
    }

    private function competition(string $when = 'upcoming'): Event
    {
        $event = $this->published($when, ['type' => Event::TYPE_COMPETITION]);
        Competition::create([
            'id' => $event->id,
            'participation_type' => 'team',
            'min_team_size' => 2,
            'max_team_size' => 4,
            'prize' => '$100',
        ]);

        return $event;
    }

    private function register(Event $event, string $status = 'confirmed'): User
    {
        $student = User::factory()->create();
        EventRegistration::create(['event_id' => $event->id, 'user_id' => $student->id, 'status' => $status]);

        return $student;
    }

    private function edit(Event $event, array $payload)
    {
        return $this->patchJson("/api/v1/org/events/{$event->slug}", $payload);
    }

    // ── nobody registered: everything is open ────────────────

    public function test_a_published_event_without_registrations_can_change_everything_and_keeps_its_status(): void
    {
        $event = $this->published();

        $this->edit($event, [
            'title' => 'A new title',
            'description' => 'New description',
            'start_date' => now()->addDays(20)->toDateString(),
            'registration_start_date' => '2020-01-01',
            'end_date' => now()->addDays(22)->toDateString(),
            'action' => 'draft', // ignored on a published event
        ])->assertOk()
            ->assertJsonPath('data.status', Event::STATUS_PUBLISHED)
            ->assertJsonPath('data.title', 'A new title')
            ->assertJsonPath('data.edit_policy.locked_fields', []);
    }

    public function test_cancelled_registrations_do_not_lock_anything(): void
    {
        $event = $this->published();
        $this->register($event, 'cancelled');
        $this->register($event, 'rejected');

        $this->edit($event, ['title' => 'Still free'])->assertOk();
    }

    // ── with registrations: the locks ────────────────────────

    public function test_with_registrations_the_title_and_type_are_locked(): void
    {
        $event = $this->published();
        $this->register($event);

        $this->edit($event, ['title' => 'Another title', 'type' => 'course'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['title', 'type'], 'errors');

        $this->assertSame($event->title, $event->fresh()->title);
    }

    public function test_a_locked_field_sent_with_its_current_value_is_accepted(): void
    {
        $event = $this->published();
        $this->register($event);

        // The edit form sends every field back.
        $this->edit($event, [
            'title' => $event->title,
            'type' => $event->type,
            'description' => 'Only this changed',
        ])->assertOk();

        $this->assertSame('Only this changed', $event->fresh()->description);
    }

    public function test_an_upcoming_event_without_registrations_can_move_its_dates_freely(): void
    {
        $event = $this->published();
        $newStart = now()->addDays(3)->toDateString();

        // The deadline moves with it: it cannot be after the start.
        $this->edit($event, [
            'start_date' => $newStart,
            'registration_start_date' => '2020-01-01',
            'end_date' => now()->addDays(4)->toDateString(),
            'registration_deadline' => $newStart,
        ])->assertOk();

        $this->assertSame($newStart, $event->fresh()->start_date->toDateString());
    }

    public function test_once_students_registered_the_start_date_is_locked_even_before_the_event_starts(): void
    {
        $upcoming = $this->published();
        $this->register($upcoming);

        $this->edit($upcoming, ['start_date' => now()->addDays(11)->toDateString()])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['start_date'], 'errors');

        $live = $this->published('live');
        $this->register($live);

        $this->edit($live, ['start_date' => now()->toDateString()])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['start_date'], 'errors');
    }

    public function test_the_end_date_and_deadline_are_compared_to_the_second_when_a_time_is_sent(): void
    {
        $event = $this->published();
        $event->update([
            'end_date' => now()->addDays(12)->setTime(17, 0),
            'registration_deadline' => now()->addDays(5)->setTime(17, 0),
        ]);
        $this->register($event);
        $day = now()->addDays(12)->toDateString();

        // Same day, earlier hour: that is shortening.
        $this->edit($event, ['end_date' => "$day 12:00:00"])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['end_date'], 'errors');

        // Same day, later hour: that is extending.
        $this->edit($event, ['end_date' => "$day 20:00:00"])->assertOk();

        $deadlineDay = now()->addDays(5)->toDateString();
        $this->edit($event, ['registration_deadline' => "$deadlineDay 09:00:00"])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['registration_deadline'], 'errors');
    }

    public function test_a_single_date_sent_alone_is_checked_against_the_stored_ones(): void
    {
        $event = $this->published();
        $start = $event->start_date->toDateString();

        // End before the stored start.
        $this->edit($event, ['end_date' => now()->addDays(5)->toDateString()])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['end_date'], 'errors');

        // Deadline after the stored start (an "extension" past the start).
        $this->edit($event, ['registration_deadline' => now()->addDays(30)->toDateString()])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['registration_deadline'], 'errors');

        // Still fine inside the limits.
        $this->edit($event, ['registration_deadline' => $start])->assertOk();

        $this->assertSame($start, $event->fresh()->registration_deadline->toDateString());
    }

    public function test_the_end_date_can_be_extended_but_not_shortened(): void
    {
        $event = $this->published('live');
        $this->register($event);

        $this->edit($event, ['end_date' => now()->addDays(2)->toDateString()])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['end_date'], 'errors');

        $extended = now()->addDays(6)->toDateString();
        $this->edit($event, ['end_date' => $extended])->assertOk();
        $this->assertSame($extended, $event->fresh()->end_date->toDateString());
    }

    public function test_the_registration_deadline_can_be_extended_but_not_shortened(): void
    {
        $event = $this->published(overrides: []);
        $event->update(['registration_deadline' => now()->addDays(5)->toDateString()]);
        $this->register($event);

        $this->edit($event, ['registration_deadline' => now()->addDays(3)->toDateString()])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['registration_deadline'], 'errors');

        $this->edit($event, ['registration_deadline' => now()->addDays(8)->toDateString()])->assertOk();
    }

    public function test_the_participation_rules_of_a_competition_are_locked(): void
    {
        $event = $this->competition();
        $this->register($event);

        $this->edit($event, ['participation_type' => 'solo'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['participation_type'], 'errors');

        $this->edit($event, ['min_team_size' => 3, 'max_team_size' => 6])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['min_team_size', 'max_team_size'], 'errors');

        // Same values: fine. The prize is still open.
        $this->edit($event, [
            'participation_type' => 'team',
            'min_team_size' => 2,
            'max_team_size' => 4,
            'prize' => '$500',
        ])->assertOk()
            ->assertJsonPath('data.prize', '$500');
    }

    public function test_description_requirements_location_and_cover_stay_open(): void
    {
        $event = $this->published();
        $this->register($event);

        $this->edit($event, [
            'description' => 'More detail',
            'requirements' => 'Bring a laptop',
            'location' => 'Irbid',
        ])->assertOk()
            ->assertJsonPath('data.location', 'Irbid');
    }

    public function test_the_edit_policy_is_returned_so_the_frontend_does_not_guess(): void
    {
        $event = $this->competition('live');
        $this->register($event);

        $this->getJson("/api/v1/org/events/{$event->slug}")
            ->assertOk()
            ->assertJsonPath('data.edit_policy.can_edit', true)
            ->assertJsonPath('data.edit_policy.has_registrations', true)
            ->assertJsonPath('data.edit_policy.locked_fields', [
                'title', 'type', 'start_date', 'participation_type', 'min_team_size', 'max_team_size',
            ])
            ->assertJsonPath('data.edit_policy.extend_only_fields', ['end_date', 'registration_deadline']);

        $this->getJson('/api/v1/org/events')
            ->assertOk()
            ->assertJsonPath('data.0.edit_policy.has_registrations', true);

        // Upcoming with registrations: the start date is locked too.
        $upcoming = $this->published();
        $this->register($upcoming);

        $this->getJson("/api/v1/org/events/{$upcoming->slug}")
            ->assertJsonPath('data.edit_policy.locked_fields', ['title', 'type', 'start_date']);
    }

    // ── ended events ─────────────────────────────────────────

    public function test_an_ended_event_cannot_be_edited(): void
    {
        $event = $this->published('ended');

        $this->edit($event, ['description' => 'Too late'])
            ->assertStatus(422)
            ->assertJsonPath('message', 'This event has ended and can no longer be edited.');

        $this->getJson("/api/v1/org/events/{$event->slug}")
            ->assertJsonPath('data.edit_policy.can_edit', false);
    }

    // ── notifying the students who registered ────────────────

    public function test_registered_students_are_told_when_the_date_or_place_changes(): void
    {
        $event = $this->published();
        $confirmed = $this->register($event, 'confirmed');
        $pending = $this->register($event, 'pending');
        $cancelled = $this->register($event, 'cancelled');

        $this->edit($event, [
            'location' => 'Irbid',
            'end_date' => now()->addDays(15)->toDateString(),
        ])->assertOk();

        foreach ([$confirmed, $pending] as $student) {
            $notification = $student->notifications()->first();
            $this->assertNotNull($notification);
            $this->assertSame('event_updated', $notification->data['kind']);
            $this->assertStringContainsString('Location: Amman → Irbid', $notification->data['message']);
        }

        $this->assertCount(0, $cancelled->notifications);
    }

    public function test_changing_only_the_description_or_prize_notifies_nobody(): void
    {
        $event = $this->competition();
        $student = $this->register($event);

        $this->edit($event, ['description' => 'Clearer text', 'prize' => '$900'])->assertOk();

        $this->assertCount(0, $student->notifications);
    }

    public function test_extending_the_registration_deadline_notifies_students(): void
    {
        $event = $this->published();
        $event->update(['registration_deadline' => now()->addDays(5)->toDateString()]);
        $student = $this->register($event);

        $this->edit($event, ['registration_deadline' => now()->addDays(8)->toDateString()])->assertOk();

        $this->assertStringContainsString('Registration deadline', $student->notifications()->first()->data['message']);
    }

    // ── audit log and ownership ──────────────────────────────

    public function test_the_audit_log_lists_the_changed_fields_but_not_their_values(): void
    {
        $event = $this->published();

        $this->edit($event, ['description' => 'Secret new text', 'location' => 'Irbid'])->assertOk();

        $log = AuditLog::where('action', 'Updated Event')->latest('id')->first();

        $this->assertEqualsCanonicalizing(['description', 'location'], $log->metadata['fields']);
        $this->assertStringNotContainsString('Secret new text', json_encode($log->toArray()));
    }

    public function test_another_organization_cannot_edit_a_published_event(): void
    {
        $event = $this->published();
        $other = Organization::create([
            'name' => 'Other', 'slug' => 'other', 'email' => 'other@example.com',
            'password' => 'Password123', 'status' => Organization::STATUS_APPROVED,
        ]);
        Sanctum::actingAs($other, ['*'], 'organization');

        $this->edit($event, ['description' => 'Hijacked'])->assertStatus(403);
    }
}