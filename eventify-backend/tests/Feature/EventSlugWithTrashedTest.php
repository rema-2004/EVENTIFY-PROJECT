<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Organization;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EventSlugWithTrashedTest extends TestCase
{
    use RefreshDatabase;

    public function test_creating_an_event_with_the_title_of_a_deleted_event_gets_a_new_slug(): void
    {
        $org = $this->makeOrganization();
        Sanctum::actingAs($org, ['*'], 'organization');

        // First event created.
        $this->postJson('/api/v1/org/events', [
            'title' => 'Demo Workshop',
            'type' => Event::TYPE_WORKSHOP,
            'description' => 'First event.',
            'action' => 'draft',
        ])->assertCreated();

        $first = Event::where('title', 'Demo Workshop')->firstOrFail();
        $this->assertSame('demo-workshop', $first->slug);

        // Delete it (draft path → soft delete).
        $this->deleteJson("/api/v1/org/events/{$first->slug}")->assertOk();
        $this->assertSoftDeleted('events', ['id' => $first->id]);

        // Creating another event with the same title should NOT 500.
        $this->postJson('/api/v1/org/events', [
            'title' => 'Demo Workshop',
            'type' => Event::TYPE_WORKSHOP,
            'description' => 'Second event, same title.',
            'action' => 'draft',
        ])->assertCreated()
            ->assertJsonPath('data.slug', 'demo-workshop-1');

        $second = Event::where('title', 'Demo Workshop')->whereNull('deleted_at')->firstOrFail();
        $this->assertSame('demo-workshop-1', $second->slug);
    }

    public function test_multiple_deleted_events_pile_up_slug_suffixes(): void
    {
        $org = $this->makeOrganization();
        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/events', [
            'title' => 'Reused Title',
            'type' => Event::TYPE_WORKSHOP,
            'description' => 'One.',
            'action' => 'draft',
        ])->assertCreated();

        $one = Event::where('title', 'Reused Title')->firstOrFail();
        $this->deleteJson("/api/v1/org/events/{$one->slug}")->assertOk();

        $this->postJson('/api/v1/org/events', [
            'title' => 'Reused Title',
            'type' => Event::TYPE_WORKSHOP,
            'description' => 'Two.',
            'action' => 'draft',
        ])->assertCreated()
            ->assertJsonPath('data.slug', 'reused-title-1');

        $two = Event::where('slug', 'reused-title-1')->firstOrFail();
        $this->deleteJson("/api/v1/org/events/{$two->slug}")->assertOk();

        $this->postJson('/api/v1/org/events', [
            'title' => 'Reused Title',
            'type' => Event::TYPE_WORKSHOP,
            'description' => 'Three.',
            'action' => 'draft',
        ])->assertCreated()
            ->assertJsonPath('data.slug', 'reused-title-2');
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