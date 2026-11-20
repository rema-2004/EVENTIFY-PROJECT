<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Organization;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EventDateTimeOrderTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_end_time_before_the_stored_start_time_on_the_same_day_is_refused(): void
    {
        [$org, $event, $day] = $this->eventStartingAt15();
        Sanctum::actingAs($org, ['*'], 'organization');

        // Only the end date is sent: the start is the stored 15:00.
        $this->patchJson("/api/v1/org/events/{$event->slug}", ['end_date' => "$day 10:00:00"])
            ->assertStatus(422)->assertJsonValidationErrors(['end_date'], 'errors');

        $this->patchJson("/api/v1/org/events/{$event->slug}", ['end_date' => "$day 18:00:00"])->assertOk();
    }

    public function test_a_plain_end_date_on_the_start_day_is_fine(): void
    {
        [$org, $event, $day] = $this->eventStartingAt15();
        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}", ['end_date' => $day])->assertOk();
    }

    public function test_a_start_time_after_the_stored_end_time_is_refused(): void
    {
        [$org, $event, $day] = $this->eventStartingAt15();
        Sanctum::actingAs($org, ['*'], 'organization');

        // Stored end is 18:00.
        $this->patchJson("/api/v1/org/events/{$event->slug}", ['start_date' => "$day 20:00:00"])
            ->assertStatus(422)->assertJsonValidationErrors(['end_date'], 'errors');
    }

    public function test_a_deadline_time_after_the_stored_start_time_on_the_same_day_is_refused(): void
    {
        [$org, $event, $day] = $this->eventStartingAt15();
        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}", ['registration_deadline' => "$day 16:00:00"])
            ->assertStatus(422)->assertJsonValidationErrors(['registration_deadline'], 'errors');

        $this->patchJson("/api/v1/org/events/{$event->slug}", ['registration_deadline' => "$day 14:00:00"])->assertOk();
    }

    /** @return array{0: Organization, 1: Event, 2: string} org, event (starts 15:00, ends 18:00), the day */
    private function eventStartingAt15(): array
    {
        $org = Organization::create([
            'name' => 'Org ' . Str::random(5),
            'slug' => 'org-' . Str::lower(Str::random(6)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);

        $day = now()->addDays(10)->toDateString();
        $title = 'Event ' . Str::random(6);

        $event = Event::create([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'Test.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_PUBLISHED,
            'location' => 'Amman',
            'start_date' => "$day 15:00:00",
            'registration_start_date' => '2020-01-01',
            'end_date' => "$day 18:00:00",
            'capacity' => 100,
        ]);

        return [$org, $event, $day];
    }
}