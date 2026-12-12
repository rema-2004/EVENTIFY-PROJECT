<?php

namespace Tests\Feature;

use App\Models\Competition;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Post;
use App\Models\Report;
use App\Models\SavedOpportunity;
use App\Models\Team;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EventDeletionTest extends TestCase
{
    use RefreshDatabase;

    private Organization $org;

    protected function setUp(): void
    {
        parent::setUp();

        $this->org = Organization::create([
            'name' => 'Deleting Org',
            'slug' => 'deleting-org',
            'email' => 'deleting@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);
    }

    // -- Helpers ---------------------------------------------------

    private function actAsOrg(?Organization $org = null): void
    {
        Sanctum::actingAs($org ?? $this->org, ['*'], 'organization');
    }

    private function student(): User
    {
        return User::factory()->create(['role' => User::ROLE_USER]);
    }

    private function makeEvent(string $status = Event::STATUS_PUBLISHED, array $extra = []): Event
    {
        $title = 'Event ' . Str::random(6);

        return Event::create(array_merge([
            'organization_id' => $this->org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(4)),
            'description' => 'A test event.',
            'type' => Event::TYPE_COMPETITION,
            'status' => $status,
            'start_date' => now()->addDays(10),
            'end_date' => now()->addDays(11),
            'registration_start_date' => now()->subDay(),
            'registration_deadline' => now()->addDays(5),
        ], $extra));
    }

    private function register(Event $event, User $user, string $status, ?Team $team = null): EventRegistration
    {
        return EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => $user->id,
            'team_id' => $team?->id,
            'status' => $status,
        ]);
    }

    private function kinds(User $user): array
    {
        return $user->notifications()->get()->map(fn ($n) => $n->data['kind'] ?? null)->all();
    }

    /**
     * A published competition with: two solo registrations (pending and
     * confirmed), one cancelled, a team with a pending invitation, a saved
     * copy, a linked post and a report.
     *
     * @return array<string, mixed>
     */
    private function busyEvent(): array
    {
        $event = $this->makeEvent();
        $event->competition()->create([
            'participation_type' => Competition::PARTICIPATION_BOTH,
            'min_team_size' => 1,
            'max_team_size' => 4,
        ]);

        $confirmed = $this->student();
        $pending = $this->student();
        $cancelled = $this->student();
        $leader = $this->student();
        $invitee = $this->student();

        $this->register($event, $confirmed, EventRegistration::STATUS_CONFIRMED);
        $this->register($event, $pending, EventRegistration::STATUS_PENDING);
        $this->register($event, $cancelled, EventRegistration::STATUS_CANCELLED);

        $team = Team::create([
            'event_id' => $event->id,
            'created_by' => $leader->id,
            'name' => 'Team One',
            'max_members' => 4,
            'is_recruiting' => true,
            'status' => Team::STATUS_OPEN,
            'submission_status' => Team::SUBMISSION_DRAFT,
        ]);
        TeamMember::create([
            'team_id' => $team->id,
            'user_id' => $leader->id,
            'role' => TeamMember::ROLE_LEADER,
            'status' => TeamMember::STATUS_APPROVED,
            'responded_at' => now(),
        ]);
        $this->register($event, $leader, EventRegistration::STATUS_PENDING, $team);

        $invitation = TeamInvitation::create([
            'team_id' => $team->id,
            'invited_user_id' => $invitee->id,
            'invited_by' => $leader->id,
            'status' => TeamInvitation::STATUS_PENDING,
        ]);

        SavedOpportunity::create(['user_id' => $confirmed->id, 'event_id' => $event->id]);

        Post::create([
            'organization_id' => $this->org->id,
            'event_id' => $event->id,
            'type' => Post::TYPE_NEW_EVENT,
            'title' => 'Join us',
            'body' => 'Come.',
        ]);

        Report::forceCreate([
            'organization_id' => $this->org->id,
            'name' => 'Event report',
            'type' => Report::TYPE_COMPREHENSIVE,
            'event_id' => $event->id,
            'period_type' => 'this_month',
            'start_date' => now()->startOfMonth(),
            'end_date' => now()->endOfMonth(),
            'format' => 'pdf',
            'data' => [],
            'generated_at' => now(),
        ]);

        return compact('event', 'confirmed', 'pending', 'cancelled', 'leader', 'invitee', 'team', 'invitation');
    }

    // -- Deleting a published event --------------------------------

    public function test_deleting_a_published_event_tells_the_registered_students_and_cancels_everything(): void
    {
        $d = $this->busyEvent();

        $this->actAsOrg();
        $this->deleteJson("/api/v1/org/events/{$d['event']->slug}")
            ->assertOk()
            ->assertJsonPath('data.students_notified', 3);

        $this->assertSoftDeleted('events', ['id' => $d['event']->id]);

        // The confirmed, the pending and the team leader are told; nobody else.
        foreach (['confirmed', 'pending', 'leader'] as $who) {
            $this->assertContains('cancelled_event', $this->kinds($d[$who]), $who);
        }
        $this->assertNotContains('cancelled_event', $this->kinds($d['cancelled']));
        $this->assertNotContains('cancelled_event', $this->kinds($d['invitee']));

        $note = $d['confirmed']->notifications()->first()->data;
        $this->assertSame($d['event']->title, $note['event_title']);
        $this->assertSame('Deleting Org', $note['organization_name']);

        // Every registration is cancelled now.
        $this->assertSame(
            0,
            EventRegistration::where('event_id', $d['event']->id)
                ->whereIn('status', [EventRegistration::STATUS_PENDING, EventRegistration::STATUS_CONFIRMED])
                ->count()
        );

        // The team is closed and its invitation cancelled.
        $this->assertSame(Team::STATUS_CLOSED, $d['team']->fresh()->status);
        $this->assertFalse((bool) $d['team']->fresh()->is_recruiting);
        $this->assertSame(TeamInvitation::STATUS_CANCELLED, $d['invitation']->fresh()->status);
    }

    public function test_every_page_still_works_after_a_published_event_is_deleted(): void
    {
        $d = $this->busyEvent();

        $this->actAsOrg();
        $this->deleteJson("/api/v1/org/events/{$d['event']->slug}")->assertOk();

        // Students.
        Sanctum::actingAs($d['confirmed']);
        $this->getJson('/api/v1/my/registrations')->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson('/api/v1/my/saved-opportunities')->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson('/api/v1/posts')->assertOk();
        $this->getJson('/api/v1/my/saved-posts')->assertOk();

        Sanctum::actingAs($d['invitee']);
        $this->getJson('/api/v1/my/invitations')->assertOk()->assertJsonCount(0, 'data');

        Sanctum::actingAs($d['leader']);
        $this->getJson("/api/v1/teams/{$d['team']->id}")->assertStatus(404);
        $this->getJson('/api/v1/my/registrations')->assertOk()->assertJsonPath('meta.total', 0);

        // The post stays, without the dead link.
        Sanctum::actingAs($d['confirmed']);
        $post = $this->getJson('/api/v1/posts')->json('data.0');
        $this->assertNotNull($post);
        $this->assertNull($post['event']);

        // The organization.
        $this->actAsOrg();
        $this->getJson('/api/v1/org/events')->assertOk();
        $this->getJson('/api/v1/org/posts')->assertOk();
        $this->getJson('/api/v1/org/dashboard')->assertOk();
        $this->getJson('/api/v1/org/reports')->assertOk()
            ->assertJsonPath('meta.summary.events_with_reports.count', 0);

        // The admin.
        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $this->getJson('/api/v1/admin/dashboard')->assertOk();
        $this->getJson('/api/v1/admin/audit-logs')->assertOk();
    }

    // -- Draft and other statuses ----------------------------------

    public function test_a_draft_is_deleted_quietly(): void
    {
        $draft = $this->makeEvent(Event::STATUS_DRAFT);

        $this->actAsOrg();
        $this->deleteJson("/api/v1/org/events/{$draft->slug}")
            ->assertOk()
            ->assertJsonPath('message', 'Draft deleted successfully');

        $this->assertSoftDeleted('events', ['id' => $draft->id]);
        $this->assertSame(0, \DB::table('notifications')->count());
    }

    public function test_an_ended_event_cannot_be_deleted(): void
    {
        $ended = $this->makeEvent(Event::STATUS_PUBLISHED, [
            'start_date' => now()->subDays(3),
            'end_date' => now()->subDays(2),
        ]);

        $this->actAsOrg();
        $this->deleteJson("/api/v1/org/events/{$ended->slug}")->assertStatus(422);

        $this->assertNotSoftDeleted('events', ['id' => $ended->id]);
    }

    public function test_pending_and_rejected_events_cannot_be_deleted(): void
    {
        $this->actAsOrg();

        foreach ([Event::STATUS_PENDING_REVIEW, Event::STATUS_REJECTED] as $status) {
            $event = $this->makeEvent($status);

            $this->deleteJson("/api/v1/org/events/{$event->slug}")->assertStatus(422);
            $this->assertNotSoftDeleted('events', ['id' => $event->id]);
        }
    }

    public function test_another_organization_cannot_delete_the_event(): void
    {
        $event = $this->makeEvent();
        $other = Organization::create([
            'name' => 'Other Org',
            'slug' => 'other-org',
            'email' => 'other@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);

        $this->actAsOrg($other);
        $this->deleteJson("/api/v1/org/events/{$event->slug}")->assertStatus(403);

        $this->assertNotSoftDeleted('events', ['id' => $event->id]);
    }
}