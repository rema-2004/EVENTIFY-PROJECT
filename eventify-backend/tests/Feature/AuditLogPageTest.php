<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AuditLogPageTest extends TestCase
{
    use RefreshDatabase;

    // -- Page size -------------------------------------------------

    public function test_the_list_pages_by_fifteen_unless_a_page_size_is_asked(): void
    {
        $this->actAsAdmin();
        $this->makeLogs(25);

        $default = $this->getJson('/api/v1/admin/audit-logs')->assertOk();
        $this->assertCount(15, $default->json('data'));
        $default->assertJsonPath('meta.per_page', 15);

        foreach ([10, 20, 50, 100] as $size) {
            $this->getJson("/api/v1/admin/audit-logs?per_page={$size}")
                ->assertOk()
                ->assertJsonPath('meta.per_page', $size);
        }

        $this->assertCount(20, $this->getJson('/api/v1/admin/audit-logs?per_page=20')->json('data'));
    }

    public function test_an_unknown_page_size_is_refused(): void
    {
        $this->actAsAdmin();

        $this->getJson('/api/v1/admin/audit-logs?per_page=7')
            ->assertStatus(422)
            ->assertJsonValidationErrors(['per_page']);
    }

    // -- Sorting ---------------------------------------------------

    public function test_the_list_can_be_sorted_by_the_table_headers(): void
    {
        $this->actAsAdmin();

        $this->makeLog(['action' => 'B action', 'actor_name' => 'Zed', 'type' => 'update', 'created_at' => '2026-12-01 10:00:00']);
        $this->makeLog(['action' => 'A action', 'actor_name' => 'Mia', 'type' => 'delete', 'created_at' => '2026-12-02 10:00:00']);
        $this->makeLog(['action' => 'C action', 'actor_name' => 'Amy', 'type' => 'create', 'created_at' => '2026-12-03 10:00:00']);

        // The default is the newest first.
        $this->getJson('/api/v1/admin/audit-logs?search=action')
            ->assertJsonPath('data.0.action', 'C action');

        $this->getJson('/api/v1/admin/audit-logs?search=action&sort=date&direction=asc')
            ->assertJsonPath('data.0.action', 'B action');

        $this->getJson('/api/v1/admin/audit-logs?search=action&sort=action&direction=asc')
            ->assertJsonPath('data.0.action', 'A action')
            ->assertJsonPath('data.2.action', 'C action');

        $this->getJson('/api/v1/admin/audit-logs?search=action&sort=actor&direction=asc')
            ->assertJsonPath('data.0.actor.name', 'Amy');

        $this->getJson('/api/v1/admin/audit-logs?search=action&sort=type&direction=desc')
            ->assertJsonPath('data.0.type', 'update');
    }

    public function test_the_list_can_be_sorted_by_status(): void
    {
        $this->actAsAdmin();

        $this->makeLog(['action' => 'Warn row', 'status' => AuditLog::STATUS_WARNING]);
        $this->makeLog(['action' => 'Fail row', 'status' => AuditLog::STATUS_FAILED]);
        $this->makeLog(['action' => 'Ok row', 'status' => AuditLog::STATUS_SUCCESS]);

        // Alphabetical: failed, success, warning.
        $this->getJson('/api/v1/admin/audit-logs?search=row&sort=status&direction=asc')
            ->assertOk()
            ->assertJsonPath('data.0.status', 'failed')
            ->assertJsonPath('data.1.status', 'success')
            ->assertJsonPath('data.2.status', 'warning');

        $this->getJson('/api/v1/admin/audit-logs?search=row&sort=status&direction=desc')
            ->assertOk()
            ->assertJsonPath('data.0.status', 'warning')
            ->assertJsonPath('data.2.status', 'failed');
    }

    public function test_the_search_also_looks_in_the_location(): void
    {
        $this->actAsAdmin();

        $this->makeLog(['action' => 'First', 'location' => AuditLog::LOCATION_USERS]);
        $this->makeLog(['action' => 'Second', 'location' => AuditLog::LOCATION_EVENTS]);

        $this->getJson('/api/v1/admin/audit-logs?search=Users Management')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.action', 'First');
    }

    public function test_an_unknown_sort_is_refused(): void
    {
        $this->actAsAdmin();

        $this->getJson('/api/v1/admin/audit-logs?sort=password')
            ->assertStatus(422)
            ->assertJsonValidationErrors(['sort']);

        $this->getJson('/api/v1/admin/audit-logs?direction=sideways')
            ->assertStatus(422)
            ->assertJsonValidationErrors(['direction']);
    }

    // -- Amman time ------------------------------------------------

    public function test_today_and_the_date_filters_use_amman_days(): void
    {
        // 10:00 on 20 December in Amman. Stored times are Amman times too.
        $this->travelTo(Carbon::parse('2026-12-20 10:00:00', 'Asia/Amman'));
        $this->actAsAdmin();

        // 01:30 on the 20th.
        $this->makeLog(['action' => 'Late night', 'created_at' => '2026-12-20 01:30:00']);
        // 23:30 on the 19th.
        $this->makeLog(['action' => 'Day before', 'created_at' => '2026-12-19 23:30:00']);

        $this->getJson('/api/v1/admin/audit-logs/summary')
            ->assertOk()
            ->assertJsonPath('data.today', 1);

        $this->getJson('/api/v1/admin/audit-logs?from=2026-12-20&to=2026-12-20')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.action', 'Late night');

        $this->getJson('/api/v1/admin/audit-logs?from=2026-12-19&to=2026-12-19')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.action', 'Day before');
    }

    public function test_the_csv_shows_amman_time(): void
    {
        $this->travelTo(Carbon::parse('2026-12-20 10:00:00', 'Asia/Amman'));
        $this->actAsAdmin();

        $this->makeLog(['action' => 'Late night', 'created_at' => '2026-12-20 01:30:00']);

        $csv = $this->get('/api/v1/admin/audit-logs/export?search=Late')->streamedContent();

        $this->assertStringContainsString('2026-12-20 01:30:00', $csv);
        $this->assertStringContainsString('Time (Asia/Amman)', $csv);
    }

    // -- Reports are logged ----------------------------------------

    public function test_admin_report_actions_are_written_to_the_audit_log(): void
    {
        $admin = $this->actAsAdmin();

        $id = $this->postJson('/api/v1/admin/reports', [
            'name' => 'Monthly users',
            'type' => 'users',
            'period_type' => 'this_month',
            'format' => 'pdf',
        ])->assertStatus(201)->json('data.id');

        $this->patchJson("/api/v1/admin/reports/{$id}", ['name' => 'Better name'])->assertOk();
        $this->deleteJson("/api/v1/admin/reports/{$id}")->assertOk();

        $this->assertDatabaseHas('audit_logs', [
            'type' => AuditLog::TYPE_CREATE,
            'action' => 'Generated Report',
            'location' => AuditLog::LOCATION_REPORTS,
            'actor_id' => $admin->id,
            'actor_role' => AuditLog::ROLE_ADMIN,
            'target_label' => 'Monthly users',
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'type' => AuditLog::TYPE_UPDATE,
            'action' => 'Renamed Report',
            'location' => AuditLog::LOCATION_REPORTS,
            'target_label' => 'Better name',
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'type' => AuditLog::TYPE_DELETE,
            'action' => 'Deleted Report',
            'location' => AuditLog::LOCATION_REPORTS,
        ]);
    }

    public function test_organization_report_actions_are_written_to_the_audit_log(): void
    {
        $org = Organization::create([
            'name' => 'Report Org',
            'slug' => 'report-org-' . Str::lower(Str::random(5)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'type' => Organization::TYPE_COMPANY,
            'status' => Organization::STATUS_APPROVED,
        ]);
        Sanctum::actingAs($org, ['*'], 'organization');

        $id = $this->postJson('/api/v1/org/reports', [
            'name' => 'All events',
            'type' => 'comprehensive',
            'period_type' => 'this_month',
            'format' => 'pdf',
        ])->assertStatus(201)->json('data.id');

        $this->patchJson("/api/v1/org/reports/{$id}", ['name' => 'Renamed'])->assertOk();
        $this->deleteJson("/api/v1/org/reports/{$id}")->assertOk();

        $this->assertDatabaseHas('audit_logs', [
            'type' => AuditLog::TYPE_CREATE,
            'action' => 'Generated Report',
            'location' => AuditLog::LOCATION_REPORTS,
            'actor_id' => $org->id,
            'actor_role' => AuditLog::ROLE_ORGANIZATION,
        ]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'Renamed Report', 'actor_id' => $org->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'Deleted Report', 'actor_id' => $org->id]);
    }

    // -- Helpers ---------------------------------------------------

    private function actAsAdmin(): User
    {
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN, 'name' => 'Admin Sara']);
        Sanctum::actingAs($admin);

        return $admin;
    }

    /**
     * Writes a row with a chosen created_at (the model sets it itself
     * and refuses later updates, so it is set before the first save).
     *
     * @param  array<string, mixed>  $attributes
     */
    private function makeLog(array $attributes = []): AuditLog
    {
        $createdAt = $attributes['created_at'] ?? null;
        unset($attributes['created_at']);

        $log = new AuditLog(array_merge([
            'type' => AuditLog::TYPE_UPDATE,
            'action' => 'Some action',
            'location' => AuditLog::LOCATION_EVENTS,
            'status' => AuditLog::STATUS_SUCCESS,
            'is_sensitive' => false,
        ], $attributes));

        if ($createdAt) {
            $log->forceFill(['created_at' => Carbon::parse($createdAt)]);
        }

        $log->save();

        return $log;
    }

    private function makeLogs(int $count): void
    {
        foreach (range(1, $count) as $i) {
            $this->makeLog(['action' => "Action {$i}"]);
        }
    }
}