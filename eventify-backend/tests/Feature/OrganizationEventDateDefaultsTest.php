<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Organization;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrganizationEventDateDefaultsTest extends TestCase
{
    use RefreshDatabase;

    public function test_date_only_end_and_deadline_are_stored_at_end_of_day_on_create(): void
    {
        $org = $this->makeOrganization();
        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/events', [
            'title' => 'Date Defaults Workshop',
            'type' => Event::TYPE_WORKSHOP,
            'description' => 'Test event.',
            'start_date' => '2027-01-12',
            'end_date' => '2027-01-12',
            'registration_start_date' => '2027-01-01',
            'registration_deadline' => '2027-01-12',
            'capacity' => 10,
            'action' => 'draft',
        ])->assertCreated();

        $event = Event::where('title', 'Date Defaults Workshop')->firstOrFail();

        $this->assertSame('2027-01-12 00:00:00', $event->start_date->format('Y-m-d H:i:s'));
        $this->assertSame('2027-01-12 23:59:59', $event->end_date->format('Y-m-d H:i:s'));
        $this->assertSame('2027-01-01 00:00:00', $event->registration_start_date->format('Y-m-d H:i:s'));
        $this->assertSame('2027-01-12 23:59:59', $event->registration_deadline->format('Y-m-d H:i:s'));
    }

    public function test_date_only_end_and_deadline_are_stored_at_end_of_day_on_update(): void
    {
        $org = $this->makeOrganization();

        $event = Event::create([
            'organization_id' => $org->id,
            'title' => 'Update Date Defaults',
            'slug' => 'update-date-defaults-' . Str::lower(Str::random(5)),
            'description' => 'Test event.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_DRAFT,
            'start_date' => Carbon::parse('2027-01-12 09:00:00'),
            'end_date' => Carbon::parse('2027-01-12 10:00:00'),
            'registration_start_date' => Carbon::parse('2027-01-01 08:00:00'),
            'registration_deadline' => Carbon::parse('2027-01-12 11:00:00'),
            'capacity' => 10,
        ]);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}", [
            'start_date' => '2027-01-14',
            'end_date' => '2027-01-14',
            'registration_deadline' => '2027-01-14',
        ])->assertOk();

        $event->refresh();

        // start_date date-only keeps the stored hour (09:00).
        $this->assertSame('2027-01-14 09:00:00', $event->start_date->format('Y-m-d H:i:s'));
        // end_date / deadline date-only close the day.
        $this->assertSame('2027-01-14 23:59:59', $event->end_date->format('Y-m-d H:i:s'));
        $this->assertSame('2027-01-14 23:59:59', $event->registration_deadline->format('Y-m-d H:i:s'));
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
}