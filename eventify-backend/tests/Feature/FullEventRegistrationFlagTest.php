<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class FullEventRegistrationFlagTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_full_event_is_not_open_for_registration(): void
    {
        $event = $this->makeEvent(capacity: 1);
        $this->confirm($event, $this->makeStudent());

        $this->getJson("/api/v1/events/{$event->slug}")
            ->assertOk()
            ->assertJsonPath('data.is_full', true)
            ->assertJsonPath('data.seats_left', 0)
            ->assertJsonPath('data.approved_count', 1)
            ->assertJsonPath('data.is_registration_open', false);
    }

    public function test_an_event_with_free_seats_is_still_open(): void
    {
        $event = $this->makeEvent(capacity: 2);
        $this->confirm($event, $this->makeStudent());

        $this->getJson("/api/v1/events/{$event->slug}")
            ->assertOk()
            ->assertJsonPath('data.is_full', false)
            ->assertJsonPath('data.seats_left', 1)
            ->assertJsonPath('data.is_registration_open', true);
    }

    public function test_an_event_without_a_capacity_is_open(): void
    {
        $event = $this->makeEvent(capacity: null);
        $this->confirm($event, $this->makeStudent());

        $this->getJson("/api/v1/events/{$event->slug}")
            ->assertOk()
            ->assertJsonPath('data.capacity', null)
            ->assertJsonPath('data.is_full', false)
            ->assertJsonPath('data.is_registration_open', true);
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

    private function makeEvent(?int $capacity): Event
    {
        $org = $this->makeOrganization();
        $title = 'Workshop ' . Str::random(6);

        return Event::create([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test event.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_PUBLISHED,
            'capacity' => $capacity,
            'start_date' => now()->addDays(5),
            'end_date' => now()->addDays(10),
        ]);
    }

    private function makeStudent(): User
    {
        return User::factory()->create(['role' => User::ROLE_USER]);
    }

    private function confirm(Event $event, User $student): EventRegistration
    {
        return EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => $student->id,
            'status' => EventRegistration::STATUS_CONFIRMED,
            'registered_at' => now(),
        ]);
    }
}