<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AuditLogTimezoneTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_platform_time_zone_is_amman(): void
    {
        $this->assertSame('Asia/Amman', config('app.timezone'));
        $this->assertSame('Asia/Amman', now()->timezoneName);
    }

    public function test_the_csv_shows_amman_time_and_says_so_in_the_header(): void
    {
        $log = AuditLog::create([
            'type' => AuditLog::TYPE_APPROVE,
            'action' => 'Approved Event',
            'status' => AuditLog::STATUS_SUCCESS,
        ]);
        DB::table('audit_logs')->where('id', $log->id)->update(['created_at' => '2026-12-10 14:30:00']);

        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $csv = $this->get('/api/v1/admin/audit-logs/export?type=approve')->streamedContent();

        $this->assertStringContainsString('"Time (Asia/Amman)",Actor', $csv);
        $this->assertStringContainsString('2026-12-10 14:30:00', $csv);
    }

    public function test_the_json_timestamp_carries_the_amman_offset(): void
    {
        $log = AuditLog::create([
            'type' => AuditLog::TYPE_APPROVE,
            'action' => 'Approved Event',
            'status' => AuditLog::STATUS_SUCCESS,
        ]);
        DB::table('audit_logs')->where('id', $log->id)->update(['created_at' => '2026-12-10 14:30:00']);

        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $ts = $this->getJson('/api/v1/admin/audit-logs')->json('data.0.timestamp');

        $this->assertSame('2026-12-10T14:30:00+03:00', $ts);
    }

    public function test_a_day_filter_means_the_amman_day(): void
    {
        foreach (['2026-12-09 23:30:00' => 'Before', '2026-12-10 00:30:00' => 'Inside'] as $time => $action) {
            $log = AuditLog::create(['type' => AuditLog::TYPE_UPDATE, 'action' => $action, 'status' => AuditLog::STATUS_SUCCESS]);
            DB::table('audit_logs')->where('id', $log->id)->update(['created_at' => $time]);
        }

        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $actions = collect($this->getJson('/api/v1/admin/audit-logs?from=2026-12-10&to=2026-12-10')->json('data'))->pluck('action');

        $this->assertEquals(['Inside'], $actions->all());
    }

    public function test_the_csv_is_limited_to_5000_rows_and_says_so(): void
    {
        $now = Carbon::now()->toDateTimeString();
        $rows = [];
        for ($i = 0; $i < 5001; $i++) {
            $rows[] = ['type' => 'update', 'action' => 'Bulk ' . $i, 'status' => 'success', 'is_sensitive' => 0, 'created_at' => $now];
        }
        foreach (array_chunk($rows, 500) as $chunk) {
            DB::table('audit_logs')->insert($chunk);
        }

        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $csv = $this->get('/api/v1/admin/audit-logs/export?type=update')->streamedContent();

        $this->assertStringContainsString('Limited to the latest 5000 records.', $csv);
        $this->assertSame(5000, substr_count($csv, 'Bulk '));
    }

    public function test_a_small_export_has_no_limit_note(): void
    {
        AuditLog::create(['type' => AuditLog::TYPE_UPDATE, 'action' => 'One', 'status' => AuditLog::STATUS_SUCCESS]);

        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $csv = $this->get('/api/v1/admin/audit-logs/export?type=update')->streamedContent();

        $this->assertStringNotContainsString('Limited to', $csv);
    }
}
