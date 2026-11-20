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

class OrgPrivacyTest extends TestCase
{
    use RefreshDatabase;

    private function organization(): Organization
    {
        return Organization::create([
            'name' => 'Tech Hub',
            'slug' => 'tech-hub',
            'email' => 'hub@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
            'representative_name' => 'Sara Ali',
            'representative_title' => 'Manager',
            'representative_phone' => '0791234567',
            'verification_submitted_at' => now(),
        ]);
    }

    public function test_a_student_sees_only_the_name_and_logo_of_the_organization(): void
    {
        $org = $this->organization();
        $title = 'Hack ' . Str::random(5);
        $event = Event::create([
            'organization_id' => $org->id, 'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'x', 'type' => Event::TYPE_COMPETITION, 'status' => Event::STATUS_PUBLISHED,
        ]);
        Competition::create(['id' => $event->id, 'participation_type' => 'both', 'min_team_size' => 2, 'max_team_size' => 4]);

        Sanctum::actingAs(User::factory()->create());
        $this->postJson("/api/v1/events/{$event->slug}/register")->assertStatus(201);

        $response = $this->getJson('/api/v1/my/registrations')->assertOk();

        $organization = $response->json('data.0.event.organization');

        $this->assertSame('Tech Hub', $organization['name']);
        $this->assertEqualsCanonicalizing(['id', 'name', 'slug', 'logo'], array_keys($organization));
        $response->assertJsonMissingPath('data.0.event.organization.email');
        $response->assertJsonMissingPath('data.0.event.organization.representative_phone');
    }

    public function test_the_organization_does_not_get_the_representative_back(): void
    {
        $org = $this->organization();
        Sanctum::actingAs($org, ['*'], 'organization');

        $this->getJson('/api/v1/org/me')
            ->assertOk()
            ->assertJsonPath('data.name', 'Tech Hub')
            ->assertJsonMissingPath('data.representative_name')
            ->assertJsonMissingPath('data.representative_title')
            ->assertJsonMissingPath('data.representative_phone')
            ->assertJsonMissingPath('data.phone');
    }

    public function test_the_admin_sees_the_representative_details(): void
    {
        $org = $this->organization();
        Sanctum::actingAs(User::factory()->create(['role' => 'admin']));

        $this->getJson("/api/v1/admin/organizations/{$org->id}")
            ->assertOk()
            ->assertJsonPath('data.representative_name', 'Sara Ali')
            ->assertJsonPath('data.representative_title', 'Manager')
            ->assertJsonPath('data.representative_phone', '0791234567')
            ->assertJsonPath('data.email', 'hub@example.com');

        $this->getJson('/api/v1/admin/organizations?status=all')
            ->assertOk()
            ->assertJsonPath('data.0.representative_phone', '0791234567');
    }

    public function test_the_organization_phone_is_no_longer_accepted_at_registration(): void
    {
        $this->postJson('/api/v1/org/register', [
            'name' => 'No Phone Org',
            'email' => 'nophone@example.com',
            'password' => 'Password123',
            'password_confirmation' => 'Password123',
            'phone' => '0790000000',
        ])->assertStatus(201);

        $this->assertNull(Organization::where('email', 'nophone@example.com')->first()->phone);
    }
}