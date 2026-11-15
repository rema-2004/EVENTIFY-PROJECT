<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Organization;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrgCancelledEventEditTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_cancelled_event_cannot_be_edited(): void
    {
        $org = Organization::create([
            'name' => 'Test Organization',
            'slug' => 'test-organization',
            'email' => 'org@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);
        Sanctum::actingAs($org, ['*'], 'organization');

        // Dates are in the future, so only the cancelled status can block the edit.
        $event = Event::create([
            'organization_id' => $org->id,
            'title' => 'Cancelled Workshop',
            'slug' => 'cancelled-workshop',
            'description' => 'A test event.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_CANCELLED,
            'location' => 'Amman',
            'start_date' => now()->addDays(10)->toDateString(),
            'end_date' => now()->addDays(12)->toDateString(),
            'registration_deadline' => now()->addDays(10)->toDateString(),
        ]);

        $this->patchJson("/api/v1/org/events/{$event->slug}", ['description' => 'Too late'])
            ->assertStatus(422)
            ->assertJsonPath('message', 'This event is closed and can no longer be edited.');

        $this->assertSame('A test event.', $event->fresh()->description);
    }
}