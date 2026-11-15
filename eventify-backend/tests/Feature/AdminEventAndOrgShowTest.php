<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminEventAndOrgShowTest extends TestCase
{
    use RefreshDatabase;

    private function makeAdmin(): User
    {
        return User::factory()->create(['role' => 'admin']);
    }

    public function test_admin_can_list_and_show_organizations_and_events(): void
    {
        $admin = $this->makeAdmin();

        $org = Organization::create([
            'name' => 'Inspected Org',
            'slug' => 'inspected-org',
            'email' => 'inspect@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_PENDING,
        ]);

        $event = Event::create([
            'organization_id' => $org->id,
            'title' => 'Inspected Event',
            'slug' => 'inspected-event-' . Str::lower(Str::random(4)),
            'description' => 'Event awaiting admin inspection.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_PUBLISHED,
        ]);

        Sanctum::actingAs($admin);

        $this->getJson('/api/v1/admin/organizations')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->getJson("/api/v1/admin/organizations/{$org->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $org->id)
            ->assertJsonPath('data.name', 'Inspected Org');

        $this->getJson('/api/v1/admin/events')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->getJson("/api/v1/admin/events/{$event->slug}")
            ->assertOk()
            ->assertJsonPath('data.slug', $event->slug)
            ->assertJsonPath('data.title', 'Inspected Event');
    }

    public function test_non_admin_and_guest_cannot_access_admin_inspection_routes(): void
    {
        $student = User::factory()->create(['role' => 'user']);
        $org = Organization::create([
            'name' => 'Other Org',
            'slug' => 'other-org',
            'email' => 'other@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);

        $this->getJson('/api/v1/admin/events')->assertStatus(401);
        $this->getJson("/api/v1/admin/organizations/{$org->id}")->assertStatus(401);

        Sanctum::actingAs($student);
        $this->getJson('/api/v1/admin/events')->assertStatus(403);
        $this->getJson("/api/v1/admin/organizations/{$org->id}")->assertStatus(403);

        Sanctum::actingAs($org);
        $this->getJson('/api/v1/admin/events')->assertStatus(403);
        $this->getJson("/api/v1/admin/organizations/{$org->id}")->assertStatus(403);
    }
}