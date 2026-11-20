<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Organization;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EventCapacityRequiredTest extends TestCase
{
    use RefreshDatabase;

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

    /** @return array<string, mixed> */
    private function payload(array $overrides = []): array
    {
        return array_merge([
            'title' => 'Capacity check',
            'type' => 'workshop',
            'description' => 'x',
            'location' => 'Amman',
            'start_date' => '2027-01-10',
            'end_date' => '2027-01-11',
            'registration_start_date' => '2027-01-01',
            'registration_deadline' => '2027-01-09',
            'action' => 'submit',
        ], $overrides);
    }

    public function test_sending_an_event_for_review_needs_a_capacity(): void
    {
        Sanctum::actingAs($this->org(), ['*'], 'organization');

        $this->postJson('/api/v1/org/events', $this->payload())
            ->assertStatus(422)
            ->assertJsonValidationErrors(['capacity'], 'errors');

        $this->postJson('/api/v1/org/events', $this->payload(['capacity' => 0]))->assertStatus(422);
        $this->postJson('/api/v1/org/events', $this->payload(['capacity' => 100001]))->assertStatus(422);

        $this->postJson('/api/v1/org/events', $this->payload(['capacity' => 50]))
            ->assertStatus(201)
            ->assertJsonPath('data.capacity', 50);
    }

    public function test_a_draft_may_leave_the_capacity_empty(): void
    {
        Sanctum::actingAs($this->org(), ['*'], 'organization');

        $this->postJson('/api/v1/org/events', [
            'title' => 'Draft without capacity',
            'type' => 'workshop',
            'description' => 'x',
            'action' => 'draft',
        ])->assertStatus(201)->assertJsonPath('data.capacity', null);
    }

    public function test_an_old_published_event_without_capacity_needs_one_when_edited(): void
    {
        $org = $this->org();
        $title = 'Old event ' . Str::random(5);
        $event = Event::create([
            'organization_id' => $org->id, 'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'x', 'type' => Event::TYPE_WORKSHOP, 'status' => Event::STATUS_PUBLISHED,
            'location' => 'Amman',
            'registration_start_date' => '2020-01-01',
            'start_date' => now()->addDays(10), 'end_date' => now()->addDays(11),
        ]);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}", ['description' => 'New text'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['capacity'], 'errors');

        $this->patchJson("/api/v1/org/events/{$event->slug}", ['description' => 'New text', 'capacity' => 40])
            ->assertOk()
            ->assertJsonPath('data.capacity', 40);
    }
}