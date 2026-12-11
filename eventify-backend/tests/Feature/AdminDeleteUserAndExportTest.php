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
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminDeleteUserAndExportTest extends TestCase
{
    use RefreshDatabase;

    // ── Delete user ───────────────────────────────────────────

    public function test_admin_soft_deletes_a_student_and_signs_them_out(): void
    {
        $admin = $this->admin();
        $student = User::factory()->create();
        $student->createToken('t');

        Sanctum::actingAs($admin);
        $this->deleteJson("/api/v1/admin/users/{$student->id}", ['reason' => 'Fake account'])->assertOk();

        $this->assertSoftDeleted('users', ['id' => $student->id]);
        $this->assertSame(0, $student->tokens()->count());

        $log = AuditLog::where('action', 'Deleted User')->first();
        $this->assertNotNull($log);
        $this->assertTrue((bool) $log->is_sensitive);
        $this->assertSame('Fake account', $log->details);

        // Gone from the admin list.
        $ids = collect($this->getJson('/api/v1/admin/users')->json('data'))->pluck('id');
        $this->assertFalse($ids->contains($student->id));
    }

    public function test_the_reason_is_optional(): void
    {
        $student = User::factory()->create();

        Sanctum::actingAs($this->admin());
        $this->deleteJson("/api/v1/admin/users/{$student->id}")->assertOk();
    }

    public function test_admin_accounts_cannot_be_deleted_and_students_cannot_use_the_route(): void
    {
        $admin = $this->admin();
        $other = $this->admin();
        $student = User::factory()->create();

        Sanctum::actingAs($admin);
        $this->deleteJson("/api/v1/admin/users/{$other->id}")->assertStatus(403);
        $this->deleteJson("/api/v1/admin/users/{$admin->id}")->assertStatus(403);

        Sanctum::actingAs($student);
        $this->deleteJson("/api/v1/admin/users/{$other->id}")->assertStatus(403);
    }

    public function test_active_registrations_are_cancelled_but_finished_events_keep_their_history(): void
    {
        $org = $this->org();
        $upcoming = $this->event($org, ['end_date' => now()->addDays(5)]);
        $past = $this->event($org, ['end_date' => now()->subDays(5)]);
        $student = User::factory()->create();

        $a = $this->register($student, $upcoming);
        $b = $this->register($student, $past);

        Sanctum::actingAs($this->admin());
        $this->deleteJson("/api/v1/admin/users/{$student->id}")->assertOk();

        $this->assertSame(EventRegistration::STATUS_CANCELLED, $a->fresh()->status);
        $this->assertSame(EventRegistration::STATUS_CONFIRMED, $b->fresh()->status);
    }

    public function test_a_deleted_team_leader_hands_the_team_to_the_longest_member(): void
    {
        $event = $this->event($this->org(), ['end_date' => now()->addDays(5)], true);
        $leader = User::factory()->create();
        $first = User::factory()->create();
        $second = User::factory()->create();
        $team = $this->teamOf($event, $leader, [$first, $second]);

        Sanctum::actingAs($this->admin());
        $this->deleteJson("/api/v1/admin/users/{$leader->id}")->assertOk();

        $this->assertSame($first->id, $team->fresh()->created_by);
        $this->assertSame('leader', TeamMember::where('team_id', $team->id)->where('user_id', $first->id)->value('role'));
        $this->assertSame('left', TeamMember::where('team_id', $team->id)->where('user_id', $leader->id)->value('status'));
        $this->assertSame(1, $first->notifications()->where('data->kind', 'team_leader_changed')->count());
    }

    public function test_a_deleted_leader_of_an_empty_team_closes_it_and_declines_waiting_requests(): void
    {
        $event = $this->event($this->org(), ['end_date' => now()->addDays(5)], true);
        $leader = User::factory()->create();
        $waiting = User::factory()->create();
        $team = $this->teamOf($event, $leader, []);

        Sanctum::actingAs($waiting);
        $this->postJson("/api/v1/teams/{$team->id}/join")->assertStatus(201);

        Sanctum::actingAs($this->admin());
        $this->deleteJson("/api/v1/admin/users/{$leader->id}")->assertOk();

        $this->assertFalse((bool) $team->fresh()->is_recruiting);
        $this->assertSame('rejected', TeamMember::where('user_id', $waiting->id)->value('status'));
        $this->assertSame(
            EventRegistration::STATUS_CANCELLED,
            EventRegistration::where('user_id', $waiting->id)->value('status')
        );
    }

    // ── Export audit log ──────────────────────────────────────

    public function test_admin_exports_the_audit_log_as_csv_with_the_filters(): void
    {
        $this->log('Approved Event', AuditLog::TYPE_APPROVE, 'Hack Night');
        $this->log('Rejected Event', AuditLog::TYPE_REJECT, 'Other');

        Sanctum::actingAs($this->admin());
        $response = $this->get('/api/v1/admin/audit-logs/export?type=approve');

        $response->assertOk();
        $this->assertStringContainsString('text/csv', $response->headers->get('Content-Type'));
        $this->assertStringContainsString('attachment', $response->headers->get('Content-Disposition'));

        $csv = $response->streamedContent();
        $this->assertStringContainsString('"Time (Asia/Amman)",Actor,Role,Type,Action', $csv);
        $this->assertStringContainsString('Approved Event', $csv);
        $this->assertStringNotContainsString('Rejected Event', $csv);

        $export = AuditLog::where('action', 'Exported Audit Log')->first();
        $this->assertNotNull($export);
        $this->assertTrue((bool) $export->is_sensitive);
    }

    public function test_csv_cells_that_look_like_formulas_are_neutralised(): void
    {
        $this->log('Approved Event', AuditLog::TYPE_APPROVE, '=HYPERLINK("http://evil")');

        Sanctum::actingAs($this->admin());
        $csv = $this->get('/api/v1/admin/audit-logs/export')->streamedContent();

        $this->assertStringContainsString("'=HYPERLINK", $csv);
    }

    public function test_only_an_admin_can_export_and_bad_filters_are_refused(): void
    {
        $this->getJson('/api/v1/admin/audit-logs/export')->assertStatus(401);

        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/v1/admin/audit-logs/export')->assertStatus(403);

        Sanctum::actingAs($this->admin());
        $this->getJson('/api/v1/admin/audit-logs/export?type=nonsense')->assertStatus(422);
    }

    // ── Helpers ───────────────────────────────────────────────

    private function admin(): User
    {
        return User::factory()->create(['role' => User::ROLE_ADMIN]);
    }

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
            // Registration stays open after the start, so the tests can still register people.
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

    /**
     * @param  array<int, User>  $members  approved members, in the order they joined
     */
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

            // Make the join order unambiguous.
            $request->refresh()->update(['responded_at' => now()->addSeconds($index)]);
        }

        return $team;
    }

    private function log(string $action, string $type, string $label): void
    {
        AuditLog::create([
            'actor_type' => User::class,
            'actor_id' => 1,
            'actor_name' => 'Someone',
            'actor_role' => AuditLog::ROLE_ADMIN,
            'type' => $type,
            'action' => $action,
            'location' => AuditLog::LOCATION_EVENTS,
            'status' => AuditLog::STATUS_SUCCESS,
            'is_sensitive' => false,
            'target_label' => $label,
            'details' => $label,
        ]);
    }
}
