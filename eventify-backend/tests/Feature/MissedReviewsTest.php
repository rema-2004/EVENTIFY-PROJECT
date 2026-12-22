<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Team;
use App\Models\TeamMember;
use App\Models\User;
use App\Support\MissedReviews;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MissedReviewsTest extends TestCase
{
    use RefreshDatabase;

    public function test_organization_cannot_approve_an_individual_registration_after_the_event_started(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org, startInPast: true);
        $student = $this->makeStudent();
        $reg = $this->makeRegistration($event, $student);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}/registrations/{$reg->id}/approve")
            ->assertStatus(422)
            ->assertJsonPath('message', 'This event has already started, so registrations can no longer be reviewed.');
    }

    public function test_organization_cannot_reject_an_individual_registration_after_the_event_started(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org, startInPast: true);
        $student = $this->makeStudent();
        $reg = $this->makeRegistration($event, $student);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}/registrations/{$reg->id}/reject", [
            'reason' => 'Too late.',
        ])->assertStatus(422)
            ->assertJsonPath('message', 'This event has already started, so registrations can no longer be reviewed.');
    }

    public function test_organization_can_still_review_an_individual_registration_before_the_event_started(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org, startInPast: false);
        $student = $this->makeStudent();
        $reg = $this->makeRegistration($event, $student);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}/registrations/{$reg->id}/approve")
            ->assertOk();

        $this->assertSame(EventRegistration::STATUS_CONFIRMED, $reg->fresh()->status);
    }

    public function test_organization_cannot_approve_a_team_after_the_event_started(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org, startInPast: true, type: Event::TYPE_COMPETITION);
        $leader = $this->makeStudent();
        $team = $this->makeTeam($event, $leader, Team::SUBMISSION_SUBMITTED);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}/teams/{$team->id}/approve")
            ->assertStatus(422)
            ->assertJsonPath('message', 'This event has already started, so teams can no longer be reviewed.');
    }

    public function test_missed_reviews_closes_pending_registrations_for_started_events(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org, startInPast: true);
        $student = $this->makeStudent();
        $reg = $this->makeRegistration($event, $student);

        $count = MissedReviews::closeAll();

        $this->assertSame(1, $count);
        $this->assertSame(EventRegistration::STATUS_CANCELLED, $reg->fresh()->status);
        $this->assertDatabaseHas('notifications', [
            'notifiable_id' => $student->id,
            'notifiable_type' => User::class,
        ]);
    }

    public function test_missed_reviews_leaves_pending_registrations_for_future_events_alone(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org, startInPast: false);
        $student = $this->makeStudent();
        $reg = $this->makeRegistration($event, $student);

        $count = MissedReviews::closeAll();

        $this->assertSame(0, $count);
        $this->assertSame(EventRegistration::STATUS_PENDING, $reg->fresh()->status);
    }

    public function test_missed_reviews_leaves_approved_registrations_alone(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org, startInPast: true);
        $student = $this->makeStudent();
        $reg = $this->makeRegistration($event, $student, EventRegistration::STATUS_CONFIRMED);

        $count = MissedReviews::closeAll();

        $this->assertSame(0, $count);
        $this->assertSame(EventRegistration::STATUS_CONFIRMED, $reg->fresh()->status);
    }

    public function test_missed_reviews_closes_submitted_teams_for_started_events(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org, startInPast: true, type: Event::TYPE_COMPETITION);
        $leader = $this->makeStudent();
        $team = $this->makeTeam($event, $leader, Team::SUBMISSION_SUBMITTED);

        $count = MissedReviews::closeAll();

        $this->assertSame(1, $count);
        $this->assertSame(Team::STATUS_CLOSED, $team->fresh()->status);
        $this->assertSame(
            EventRegistration::STATUS_CANCELLED,
            EventRegistration::where('team_id', $team->id)->where('user_id', $leader->id)->value('status')
        );
    }

    // -- Helpers ---------------------------------------------------

    private function makeOrganization(): Organization
    {
        $name = 'Org ' . Str::random(5);

        return Organization::create([
            'name' => $name,
            'slug' => Str::slug($name) . '-' . Str::lower(Str::random(5)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'type' => Organization::TYPE_COMPANY,
            'status' => Organization::STATUS_APPROVED,
            'verification_submitted_at' => now(),
        ]);
    }

    private function makeEvent(Organization $org, bool $startInPast, string $type = Event::TYPE_WORKSHOP): Event
    {
        $title = 'Event ' . Str::random(6);

        return Event::create([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test event.',
            'type' => $type,
            'status' => Event::STATUS_PUBLISHED,
            'start_date' => $startInPast ? now()->subDay() : now()->addDays(7),
            'end_date' => $startInPast ? now()->addDays(2) : now()->addDays(14),
        ]);
    }

    private function makeStudent(): User
    {
        return User::factory()->create(['role' => User::ROLE_USER]);
    }

    private function makeRegistration(Event $event, User $student, string $status = EventRegistration::STATUS_PENDING): EventRegistration
    {
        return EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => $student->id,
            'status' => $status,
            'registered_at' => now(),
        ]);
    }

    private function makeTeam(Event $event, User $leader, string $submissionStatus): Team
    {
        $team = Team::create([
            'event_id' => $event->id,
            'created_by' => $leader->id,
            'name' => 'Team ' . Str::random(5),
            'max_members' => 3,
            'status' => Team::STATUS_OPEN,
            'submission_status' => $submissionStatus,
            'is_recruiting' => true,
        ]);

        TeamMember::create([
            'team_id' => $team->id,
            'user_id' => $leader->id,
            'role' => TeamMember::ROLE_LEADER,
            'status' => TeamMember::STATUS_APPROVED,
        ]);

        EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => $leader->id,
            'team_id' => $team->id,
            'status' => EventRegistration::STATUS_PENDING,
            'registered_at' => now(),
        ]);

        return $team;
    }
}