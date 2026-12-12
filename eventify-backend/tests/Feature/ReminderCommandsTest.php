<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;
use Tests\TestCase;

class ReminderCommandsTest extends TestCase
{
    use RefreshDatabase;

    private Organization $org;

    protected function setUp(): void
    {
        parent::setUp();

        $this->org = Organization::create([
            'name' => 'Reminder Org',
            'slug' => 'reminder-org',
            'email' => 'reminder@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);
    }

    private function admin(string $status = User::STATUS_ACTIVE): User
    {
        return User::factory()->create(['role' => User::ROLE_ADMIN, 'status' => $status]);
    }

    private function student(): User
    {
        return User::factory()->create(['role' => User::ROLE_USER]);
    }

    private function event(string $status, array $extra = []): Event
    {
        $title = 'Event ' . Str::random(6);

        return Event::create(array_merge([
            'organization_id' => $this->org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(4)),
            'description' => 'A test event.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => $status,
            'location' => 'Amman',
            'start_date' => now()->addDays(10),
            'end_date' => now()->addDays(11),
            'registration_start_date' => now()->addDays(2),
            'registration_deadline' => now()->addDays(8),
        ], $extra));
    }

    private function kinds(User $user): array
    {
        return $user->notifications()->get()->map(fn ($n) => $n->data['kind'] ?? null)->all();
    }

    private function register(Event $event, User $user, string $status): void
    {
        EventRegistration::create(['event_id' => $event->id, 'user_id' => $user->id, 'status' => $status]);
    }

    // -- Review reminders (admins) ---------------------------------

    public function test_the_admins_are_reminded_once_when_registration_is_about_to_open(): void
    {
        $one = $this->admin();
        $two = $this->admin();
        $suspended = $this->admin(User::STATUS_SUSPENDED);
        $event = $this->event(Event::STATUS_PENDING_REVIEW, ['registration_start_date' => now()->addHours(10)]);

        $this->artisan('notifications:review-reminders')->assertExitCode(0);

        $this->assertSame(['event_review_reminder'], $this->kinds($one));
        $this->assertSame(['event_review_reminder'], $this->kinds($two));
        $this->assertSame([], $this->kinds($suspended));

        $note = $one->notifications()->first()->data;
        $this->assertSame($event->id, $note['event_id']);
        $this->assertSame('Reminder Org', $note['organization_name']);

        // Running again later does not say it twice.
        $this->artisan('notifications:review-reminders')->assertExitCode(0);
        $this->assertSame(1, $one->notifications()->count());
    }

    public function test_events_that_are_not_close_or_not_waiting_are_not_reminded(): void
    {
        $admin = $this->admin();

        $this->event(Event::STATUS_PENDING_REVIEW, ['registration_start_date' => now()->addDays(3)]);   // too far
        $this->event(Event::STATUS_PENDING_REVIEW, ['registration_start_date' => now()->subHour()]);    // already open
        $this->event(Event::STATUS_PENDING_REVIEW, ['registration_start_date' => null]);                // no date
        $this->event(Event::STATUS_PUBLISHED, ['registration_start_date' => now()->addHours(5)]);       // reviewed
        $this->event(Event::STATUS_DRAFT, ['registration_start_date' => now()->addHours(5)]);           // not sent

        $this->artisan('notifications:review-reminders')->assertExitCode(0);

        $this->assertSame([], $this->kinds($admin));
    }

    // -- Event reminders (students) --------------------------------

    public function test_accepted_students_are_reminded_once_a_day_before_the_event(): void
    {
        $event = $this->event(Event::STATUS_PUBLISHED, ['start_date' => now()->addHours(10), 'end_date' => now()->addHours(14)]);

        $accepted = $this->student();
        $waiting = $this->student();
        $cancelled = $this->student();
        $this->register($event, $accepted, EventRegistration::STATUS_CONFIRMED);
        $this->register($event, $waiting, EventRegistration::STATUS_PENDING);
        $this->register($event, $cancelled, EventRegistration::STATUS_CANCELLED);

        $this->artisan('notifications:event-reminders')->assertExitCode(0);

        $this->assertSame(['event_reminder'], $this->kinds($accepted));
        $this->assertSame([], $this->kinds($waiting));
        $this->assertSame([], $this->kinds($cancelled));

        $note = $accepted->notifications()->first()->data;
        $this->assertSame($event->id, $note['event_id']);
        $this->assertSame('Amman', $note['location']);

        $this->artisan('notifications:event-reminders')->assertExitCode(0);
        $this->assertSame(1, $accepted->notifications()->count());
    }

    public function test_events_far_away_or_not_published_send_no_reminder(): void
    {
        $far = $this->event(Event::STATUS_PUBLISHED, ['start_date' => now()->addDays(3), 'end_date' => now()->addDays(4)]);
        $pending = $this->event(Event::STATUS_PENDING_REVIEW, ['start_date' => now()->addHours(10), 'end_date' => now()->addHours(12)]);
        $past = $this->event(Event::STATUS_PUBLISHED, ['start_date' => now()->subHours(2), 'end_date' => now()->addHours(2)]);

        $student = $this->student();
        foreach ([$far, $pending, $past] as $event) {
            $this->register($event, $student, EventRegistration::STATUS_CONFIRMED);
        }

        $this->artisan('notifications:event-reminders')->assertExitCode(0);

        $this->assertSame([], $this->kinds($student));
    }

    public function test_a_student_who_is_suspended_is_not_reminded(): void
    {
        $event = $this->event(Event::STATUS_PUBLISHED, ['start_date' => now()->addHours(10), 'end_date' => now()->addHours(12)]);
        $student = User::factory()->create(['role' => User::ROLE_USER, 'status' => User::STATUS_SUSPENDED]);
        $this->register($event, $student, EventRegistration::STATUS_CONFIRMED);

        $this->artisan('notifications:event-reminders')->assertExitCode(0);

        $this->assertSame([], $this->kinds($student));
    }

    // -- The schedule ----------------------------------------------

    public function test_both_commands_are_scheduled(): void
    {
        Artisan::call('schedule:list');
        $output = Artisan::output();

        $this->assertStringContainsString('notifications:review-reminders', $output);
        $this->assertStringContainsString('notifications:event-reminders', $output);
    }
}