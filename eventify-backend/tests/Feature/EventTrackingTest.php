<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventShare;
use App\Models\EventView;
use App\Models\User;
use App\Models\Organization;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EventTrackingTest extends TestCase
{
    use RefreshDatabase;

    private function makeEvent(string $status = Event::STATUS_PUBLISHED): Event
    {
        $org = Organization::create([
            'name' => 'Tracking Org',
            'slug' => 'tracking-org-' . Str::lower(Str::random(6)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);

        return Event::create([
            'organization_id' => $org->id,
            'title' => 'Tracked Event',
            'slug' => 'tracked-event-' . Str::lower(Str::random(6)),
            'description' => 'Event used to test views and shares.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => $status,
        ]);
    }

    private function publishedEvent(): Event
    {
        return $this->makeEvent();
    }

    private function url(Event $event, string $suffix = ''): string
    {
        return '/api/v1/events/' . $event->slug . $suffix;
    }

    public function test_guest_views_are_not_counted(): void
    {
        $event = $this->publishedEvent();

        $this->getJson($this->url($event))->assertOk();

        $this->assertSame(0, EventView::count());
    }

    public function test_every_open_by_a_signed_in_student_is_counted(): void
    {
        $event = $this->publishedEvent();
        $student = User::factory()->create();
        Sanctum::actingAs($student);

        $this->getJson($this->url($event))->assertOk();
        $this->getJson($this->url($event))->assertOk();
        $this->getJson($this->url($event))->assertOk();

        $this->assertSame(3, EventView::count());
        $this->assertSame(3, EventView::where('user_id', $student->id)->count());
    }

    public function test_views_of_different_students_add_up(): void
    {
        $event = $this->publishedEvent();

        Sanctum::actingAs(User::factory()->create());
        $this->getJson($this->url($event))->assertOk();
        Sanctum::actingAs(User::factory()->create());
        $this->getJson($this->url($event))->assertOk();

        $this->assertSame(2, EventView::count());
    }

    public function test_admin_views_are_not_counted(): void
    {
        $event = $this->publishedEvent();
        Sanctum::actingAs(User::factory()->create(['role' => 'admin']));

        $this->getJson($this->url($event))->assertOk();

        $this->assertSame(0, EventView::count());
    }

    public function test_the_owning_organization_views_are_not_counted(): void
    {
        $event = $this->publishedEvent();
        Sanctum::actingAs($event->organization, ['*'], 'organization');

        $this->getJson($this->url($event))->assertOk();

        $this->assertSame(0, EventView::count());
    }

    public function test_an_unpublished_event_is_not_found_and_not_counted(): void
    {
        $event = $this->makeEvent(Event::STATUS_DRAFT);
        Sanctum::actingAs(User::factory()->create());

        $this->getJson($this->url($event))->assertStatus(404);

        $this->assertSame(0, EventView::count());
    }

    public function test_every_share_click_is_recorded_for_guests_and_students(): void
    {
        $event = $this->publishedEvent();

        $this->postJson($this->url($event, '/share'))
            ->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.shares_count', 1);

        $student = User::factory()->create();
        Sanctum::actingAs($student);
        $this->postJson($this->url($event, '/share'))
            ->assertStatus(201)
            ->assertJsonPath('data.shares_count', 2);

        $this->assertSame(2, EventShare::count());
        $this->assertSame(1, EventShare::whereNull('user_id')->count());
        $this->assertSame(1, EventShare::where('user_id', $student->id)->count());
    }

    public function test_sharing_an_unpublished_event_is_refused(): void
    {
        $event = $this->makeEvent(Event::STATUS_DRAFT);

        $this->postJson($this->url($event, '/share'))
            ->assertStatus(404)
            ->assertJsonPath('success', false);

        $this->assertSame(0, EventShare::count());
    }
}