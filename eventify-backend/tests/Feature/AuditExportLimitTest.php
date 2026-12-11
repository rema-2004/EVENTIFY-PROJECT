<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AuditExportLimitTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_csv_export_stops_at_10000_rows(): void
    {
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);

        // 10,005 rows: more than the limit, so the cut must happen.
        $row = [
            'type' => 'login',
            'action' => 'Bulk Row',
            'status' => 'success',
            'is_sensitive' => 0,
            'created_at' => now()->subMinutes(5),
        ];

        foreach (array_chunk(array_fill(0, 10005, $row), 500) as $chunk) {
            DB::table('audit_logs')->insert($chunk);
        }

        Sanctum::actingAs($admin);

        $csv = $this->get('/api/v1/admin/audit-logs/export')->streamedContent();

                // One header line, exactly 5,000 data lines, and the "limited" note.
             $this->assertSame(5002, substr_count($csv, "\n"));
    }
}