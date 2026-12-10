<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Competition;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\Team;
use App\Models\TeamMember;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AccountDeletionTest extends TestCase
{
    use RefreshDatabase;

    private function body(array $extra = []): array
    {
        return $extra + ['password' => 'Password123', 'confirmation' => 'حذف حسابي'];
    }

    private function student(): User
    {
        return User::factory()->create(['password' => 'Password123']);
    }

    public function test_a_student_schedules_the_deletion_and_is_signed_out(): void
    {
        Mail::fake();
        $student = $this->student();
        $student->createToken('t');

        Sanctum::actingAs($student);
        $response = $this->deleteJson('/api/v1/profile', $this->body(['reason' => 'Not using it']))->assertOk();

        $student->refresh();
        $this->assertNotNull($student->deletion_scheduled_at);
        $this->assertEqualsWithDelta(14, now()->diffInDays($student->deletion_scheduled_at, false), 1);
        $this->assertNotNull($response->json('data.deletion_scheduled_at'));
        $this->assertSame(0, $student->tokens()->count());
        $this->assertNull($student->deleted_at);

        $log = AuditLog::where('action', 'Requested Account Deletion')->first();
        $this->assertNotNull($log);
        $this->assertSame('Not using it', $log->details);
    }

    public function test_the_password_and_the_confirmation_words_are_required(): void
    {
        $student = $this->student();
        Sanctum::actingAs($student);

        $this->deleteJson('/api/v1/profile', $this->body(['password' => 'WrongPass1']))->assertStatus(422);
        $this->deleteJson('/api/v1/profile', ['password' => 'Password123'])->assertStatus(422);
        $this->deleteJson('/api/v1/profile', $this->body(['confirmation' => 'maybe']))->assertStatus(422);

        $this->assertNull($student->fresh()->deletion_scheduled_at);
    }

    public function test_it_cannot_be_requested_twice_and_guests_are_refused(): void
    {
        Mail::fake();
        $this->deleteJson('/api/v1/profile', $this->body())->assertStatus(401);

        $student = $this->student();
        Sanctum::actingAs($student);
        $this->deleteJson('/api/v1/profile', $this->body())->assertOk();
        $this->deleteJson('/api/v1/profile', $this->body())->assertStatus(422);
    }

    public function test_upcoming_registrations_are_cancelled_but_finished_events_keep_their_history(): void
    {
        Mail::fake();
        $org = $this->org();
        $upcoming = $this->event($org, ['end_date' => now()->addDays(5)]);
        $past = $this->event($org, ['end_date' => now()->subDays(5)]);
        $student = $this->student();

        $a = $this->register($student, $upcoming);
        $b = $this->register($student, $past);

        Sanctum::actingAs($student);
        $this->deleteJson('/api/v1/profile', $this->body())->assertOk();

        $this->assertSame(EventRegistration::STATUS_CANCELLED, $a->fresh()->status);
        $this->assertSame(EventRegistration::STATUS_CONFIRMED, $b->fresh()->status);
    }

    public function test_a_leader_hands_the_team_over_to_the_longest_member(): void
    {
        Mail::fake();
        $event = $this->event($this->org(), ['end_date' => now()->addDays(5)], true);
        $leader = $this->student();
        $first = User::factory()->create();
        $team = $this->teamOf($event, $leader, [$first]);

        Sanctum::actingAs($leader);
        $this->deleteJson('/api/v1/profile', $this->body())->assertOk();

        $this->assertSame($first->id, $team->fresh()->created_by);
        $this->assertSame('left', TeamMember::where('team_id', $team->id)->where('user_id', $leader->id)->value('status'));
        $this->assertSame(1, $first->notifications()->where('data->kind', 'team_leader_changed')->count());
    }

    public function test_a_leader_of_an_empty_team_stops_it_recruiting(): void
    {
        Mail::fake();
        $event = $this->event($this->org(), ['end_date' => now()->addDays(5)], true);
        $leader = $this->student();
        $team = $this->teamOf($event, $leader, []);

        Sanctum::actingAs($leader);
        $this->deleteJson('/api/v1/profile', $this->body())->assertOk();

        $this->assertFalse((bool) $team->fresh()->is_recruiting);
    }

    public function test_logging_in_within_the_period_cancels_the_deletion(): void
    {
        Mail::fake();
        $student = $this->student();

        Sanctum::actingAs($student);
        $this->deleteJson('/api/v1/profile', $this->body())->assertOk();

        $this->postJson('/api/v1/login', ['login' => $student->email, 'password' => 'Password123'])
            ->assertOk()
            ->assertJsonPath('data.deletion_cancelled', true);

        $this->assertNull($student->fresh()->deletion_scheduled_at);
        $this->assertNotNull(AuditLog::where('action', 'Cancelled Account Deletion')->first());

        // A normal login does not report a cancellation.
        $this->postJson('/api/v1/login', ['login' => $student->email, 'password' => 'Password123'])
            ->assertJsonPath('data.deletion_cancelled', false);
    }

    public function test_a_banned_account_cannot_cancel_the_deletion_by_logging_in(): void
    {
        $student = $this->student();
        $student->forceFill(['status' => User::STATUS_BANNED, 'deletion_scheduled_at' => now()->addDays(3)])->save();

        $this->postJson('/api/v1/login', ['login' => $student->email, 'password' => 'Password123'])->assertStatus(403);

        $this->assertNotNull($student->fresh()->deletion_scheduled_at);
    }

    public function test_the_purge_removes_personal_data_only_after_the_period(): void
    {
        $due = User::factory()->create(['name' => 'Sara Ali', 'email' => 'sara@example.com', 'about' => 'Hello']);
        $due->forceFill(['deletion_scheduled_at' => now()->subMinute()])->save();
        $waiting = User::factory()->create();
        $waiting->forceFill(['deletion_scheduled_at' => now()->addDays(3)])->save();

        $this->artisan('accounts:purge-deleted')->expectsOutput('Deleted 1 account(s).')->assertSuccessful();

        $this->assertSoftDeleted('users', ['id' => $due->id]);
        $row = User::withTrashed()->find($due->id);
        $this->assertSame('Deleted user', $row->name);
        $this->assertNotSame('sara@example.com', $row->email);
        $this->assertNull($row->about);
        $this->assertNull($row->deletion_scheduled_at);

        $this->assertNull($waiting->fresh()->deleted_at);

        // The email can be registered again.
        $this->postJson('/api/v1/register', ['name' => 'Sara New', 'email' => 'sara@example.com', 'password' => 'Password123', 'password_confirmation' => 'Password123'])
            ->assertStatus(201);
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

    private function event(Organization $org, array $overrides = [], bool $competition = false): Event
    {
        $title = 'Event ' . Str::random(6);

        $event = Event::create(array_merge([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'Test.',
            'type' => $competition ? Event::TYPE_COMPETITION : Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_PUBLISHED,
            'start_date' => now()->subDays(10),
            'registration_deadline' => now()->addDays(30),
        ], $overrides));

        if ($competition) {
            Competition::create(['id' => $event->id, 'participation_type' => 'both', 'min_team_size' => 2, 'max_team_size' => 4]);
        }

        return $event;
    }

    private function register(User $user, Event $event): EventRegistration
    {
        return EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => $user->id,
            'status' => EventRegistration::STATUS_CONFIRMED,
            'registered_at' => now(),
        ]);
    }

    /** @param array<int, User> $members approved members, in join order */
    private function teamOf(Event $event, User $leader, array $members): Team
    {
        Sanctum::actingAs($leader);
        $team = Team::find(
            $this->postJson("/api/v1/events/{$event->slug}/teams", ['name' => 'Alpha', 'max_members' => 4])
                ->assertStatus(201)->json('data.id')
        );

        foreach ($members as $index => $member) {
            Sanctum::actingAs($member);
            $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);
            $request = TeamMember::where('team_id', $team->id)->where('user_id', $member->id)->first();

            Sanctum::actingAs($leader);
            $this->patchJson("/api/v1/teams/{$team->id}/requests/{$request->id}", ['action' => 'approve'])->assertOk();
            $request->refresh()->update(['responded_at' => now()->addSeconds($index)]);
        }

        return $team;
    }
}