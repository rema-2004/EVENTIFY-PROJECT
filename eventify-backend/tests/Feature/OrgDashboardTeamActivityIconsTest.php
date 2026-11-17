<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Event;
use App\Models\Organization;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrgDashboardTeamActivityIconsTest extends TestCase
{
    use RefreshDatabase;

    public function test_team_events_in_recent_activity_use_the_existing_icon_types(): void
    {
        $org = Organization::create([
            'name' => 'Test Organization',
            'slug' => 'test-organization',
            'email' => 'org@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);
        Sanctum::actingAs($org, ['*'], 'organization');

        $event = Event::create([
            'organization_id' => $org->id,
            'title' => 'AI Challenge',
            'slug' => 'ai-challenge',
            'description' => 'A test event.',
            'type' => Event::TYPE_COMPETITION,
            'status' => Event::STATUS_PUBLISHED,
            'location' => 'Amman',
            'start_date' => now()->addDays(10)->toDateString(),
            'end_date' => now()->addDays(12)->toDateString(),
            'registration_deadline' => now()->addDays(5)->toDateString(),
        ]);

        foreach ([
            [AuditLog::TYPE_UPDATE, 'Submitted Team'],
            [AuditLog::TYPE_APPROVE, 'Approved Team'],
            [AuditLog::TYPE_REJECT, 'Rejected Team'],
        ] as [$type, $action]) {
            AuditLog::record(
                type: $type,
                action: $action,
                location: AuditLog::LOCATION_EVENTS,
                actor: $org,
                target: $event,
                metadata: ['team_name' => 'Alpha'],
            );
        }

        $activity = collect(
            $this->getJson('/api/v1/org/dashboard')->assertOk()->json('data.recentActivity')
        );

        $byText = fn (string $needle) => $activity->first(
            fn (array $row) => str_contains($row['text'], $needle)
        );

        $this->assertSame(['applicant', 'groups'], [
            $byText('was submitted to')['type'], $byText('was submitted to')['icon'],
        ]);
        $this->assertSame(['approval', 'check_circle'], [
            $byText('was approved in')['type'], $byText('was approved in')['icon'],
        ]);
        // A rejected team is final now, so the text says "rejected".
        $this->assertSame(['rejection', 'cancel'], [
            $byText('was rejected in')['type'], $byText('was rejected in')['icon'],
        ]);
    }
}