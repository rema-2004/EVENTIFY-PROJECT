<?php

namespace Tests\Feature;

use App\Models\Competition;
use App\Models\Event;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrganizationPublicPageTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_student_sees_the_public_page_of_an_approved_organization(): void
    {
        $org = $this->org(['description' => 'We run hackathons.', 'type' => 'Company', 'city' => 'Amman', 'country' => 'Jordan', 'website' => 'https://acme.example']);
        $this->event($org, 'published');

        Sanctum::actingAs(User::factory()->create());

        $this->getJson("/api/v1/organizations/{$org->slug}")
            ->assertOk()
            ->assertJsonPath('data.name', $org->name)
            ->assertJsonPath('data.description', 'We run hackathons.')
            ->assertJsonPath('data.type', 'Company')
            ->assertJsonPath('data.city', 'Amman')
            ->assertJsonPath('data.country', 'Jordan')
            ->assertJsonPath('data.website', 'https://acme.example')
            ->assertJsonPath('data.is_verified', true)
            ->assertJsonCount(1, 'data.events');
    }

    public function test_private_data_is_never_returned(): void
    {
        $org = $this->org(['phone' => '0790000000', 'admin_notes' => 'secret', 'representative_name' => 'Boss']);

        Sanctum::actingAs(User::factory()->create());

        $data = $this->getJson("/api/v1/organizations/{$org->slug}")->assertOk()->json('data');

        foreach (['email', 'phone', 'admin_notes', 'representative_name', 'license_document', 'password'] as $key) {
            $this->assertArrayNotHasKey($key, $data);
        }
    }

    public function test_only_published_events_are_listed(): void
    {
        $org = $this->org();
        $this->event($org, 'published');
        $this->event($org, 'pending_review');
        $this->event($org, 'rejected');

        Sanctum::actingAs(User::factory()->create());

        $this->getJson("/api/v1/organizations/{$org->slug}")
            ->assertOk()
            ->assertJsonCount(1, 'data.events');
    }

    public function test_guests_are_refused(): void
    {
        $org = $this->org();

        $this->getJson("/api/v1/organizations/{$org->slug}")->assertStatus(401);
    }

    public function test_unapproved_and_unknown_organizations_are_not_found(): void
    {
        Sanctum::actingAs(User::factory()->create());

        foreach (['pending', 'rejected', 'suspended'] as $status) {
            $org = $this->org(['status' => $status]);
            $this->getJson("/api/v1/organizations/{$org->slug}")->assertStatus(404);
        }

        $this->getJson('/api/v1/organizations/no-such-org')->assertStatus(404);
    }

    // ── Helpers ───────────────────────────────────────────────

    private function org(array $extra = []): Organization
    {
        return Organization::create($extra + [
            'name' => 'Acme ' . Str::random(4),
            'slug' => 'acme-' . Str::lower(Str::random(6)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);
    }

    private function event(Organization $org, string $status): Event
    {
        $title = 'Hack ' . Str::random(5);
        $event = Event::create([
            'organization_id' => $org->id, 'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'x', 'type' => Event::TYPE_COMPETITION, 'status' => $status,
            'capacity' => 10, 'location' => 'Amman',
            'registration_start_date' => now()->subDay(),
            'registration_deadline' => now()->addDays(5),
            'start_date' => now()->addDays(10),
            'end_date' => now()->addDays(11),
        ]);
        Competition::create(['id' => $event->id, 'participation_type' => 'both', 'min_team_size' => 2, 'max_team_size' => 4]);

        return $event;
    }
}