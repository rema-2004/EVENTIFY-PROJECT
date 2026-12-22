<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PastDateValidationTest extends TestCase
{
    use RefreshDatabase;

    // -- Organization store / update ---------------------------

    public function test_store_submit_rejects_a_start_date_in_the_past(): void
    {
        $org = $this->makeOrganization();
        Sanctum::actingAs($org, ['*'], 'organization');

        $response = $this->postJson('/api/v1/org/events', $this->submitPayload([
            'start_date' => now()->subDay()->toDateString(),
            'end_date' => now()->addDays(3)->toDateString(),
            'registration_start_date' => now()->subDays(2)->toDateString(),
            'registration_deadline' => null,
        ]));

        $response->assertStatus(422);
        $this->assertArrayHasKey('start_date', $response->json('errors'));
    }

    public function test_store_accepts_a_start_date_of_today(): void
    {
        $org = $this->makeOrganization();
        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/events', $this->submitPayload([
            'start_date' => now()->toDateString(),
            'end_date' => now()->addDay()->toDateString(),
            'registration_start_date' => now()->toDateString(),
            'registration_deadline' => now()->toDateString(),
        ]))->assertCreated();
    }

    public function test_store_draft_rejects_a_start_date_in_the_past(): void
    {
        $org = $this->makeOrganization();
        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/events', [
            'title' => 'Draft With Past Date',
            'type' => Event::TYPE_WORKSHOP,
            'description' => 'A test event.',
            'start_date' => now()->subDay()->toDateString(),
            'action' => 'draft',
        ])->assertStatus(422);
    }

    public function test_update_submit_rejects_a_start_date_in_the_past(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org, [
            'status' => Event::STATUS_DRAFT,
            'start_date' => now()->addDays(2),
            'end_date' => now()->addDays(4),
            'registration_start_date' => now(),
            'registration_deadline' => now()->addDay(),
            'capacity' => 20,
            'location' => 'Amman',
        ]);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}", [
            'action' => 'submit',
            'start_date' => now()->subDay()->toDateString(),
            'end_date' => now()->addDays(4)->toDateString(),
        ])->assertStatus(422);
    }

           public function test_editing_a_published_event_keeps_working_with_its_past_start_date(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org, [
            'status' => Event::STATUS_PUBLISHED,
            'start_date' => now()->subDay(),
            'end_date' => now()->addDay(),
            'registration_start_date' => now()->subDays(3),
            'registration_deadline' => now()->subDays(2),
            'capacity' => 20,
            'location' => 'Amman',
        ]);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson("/api/v1/org/events/{$event->slug}", [
            'description' => 'Updated description.',
            'start_date' => $event->start_date->toDateString(),
        ])->assertOk();
    }

    // -- Admin approve -----------------------------------------

    public function test_admin_cannot_approve_an_event_that_has_already_ended(): void
    {
        Mail::fake();

        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
        $org = $this->makeOrganization();

        $event = $this->makeEvent($org, [
            'status' => Event::STATUS_PENDING_REVIEW,
            'start_date' => now()->subDays(4),
            'end_date' => now()->subDays(2),
        ]);

        Sanctum::actingAs($admin);

        $this->patchJson("/api/v1/admin/events/{$event->slug}/approve")
            ->assertStatus(422)
            ->assertJsonPath('message', 'Cannot approve this event: it has already ended.');
    }

    public function test_admin_cannot_approve_when_the_registration_deadline_has_passed(): void
    {
        Mail::fake();

        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
        $org = $this->makeOrganization();

        $event = $this->makeEvent($org, [
            'status' => Event::STATUS_PENDING_REVIEW,
            'start_date' => now()->addDays(3),
            'end_date' => now()->addDays(5),
            'registration_deadline' => now()->subDay(),
        ]);

        Sanctum::actingAs($admin);

        $this->patchJson("/api/v1/admin/events/{$event->slug}/approve")
            ->assertStatus(422)
            ->assertJsonPath('message', 'Cannot approve this event: its registration deadline has already passed.');
    }

    public function test_admin_can_approve_a_future_event(): void
    {
        Mail::fake();

        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
        $org = $this->makeOrganization();

        $event = $this->makeEvent($org, [
            'status' => Event::STATUS_PENDING_REVIEW,
            'start_date' => now()->addDays(2),
            'end_date' => now()->addDays(4),
            'registration_deadline' => now()->addDay(),
        ]);

        Sanctum::actingAs($admin);

        $this->patchJson("/api/v1/admin/events/{$event->slug}/approve")->assertOk();
        $this->assertSame(Event::STATUS_PUBLISHED, $event->fresh()->status);
    }

    // -- Helpers ---------------------------------------------------

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function submitPayload(array $overrides = []): array
    {
        return array_merge([
            'title' => 'Past Date Workshop',
            'type' => Event::TYPE_WORKSHOP,
            'description' => 'A test event.',
            'location' => 'Amman',
            'start_date' => now()->addDays(2)->toDateString(),
            'end_date' => now()->addDays(4)->toDateString(),
            'registration_start_date' => now()->toDateString(),
            'registration_deadline' => now()->addDay()->toDateString(),
            'capacity' => 20,
            'action' => 'submit',
        ], $overrides);
    }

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

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function makeEvent(Organization $org, array $overrides = []): Event
    {
        $title = $overrides['title'] ?? 'Event ' . Str::random(6);

        return Event::create(array_merge([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test event.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_DRAFT,
        ], $overrides));
    }
}