<?php

namespace Tests\Feature;

use App\Models\Organization;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrgDescriptionRequiredTest extends TestCase
{
    use RefreshDatabase;

    // ── Verification (sign-up step 2) ─────────────────────────

    public function test_verification_is_refused_without_a_description(): void
    {
        Storage::fake('local');
        $org = $this->org(['status' => 'pending']);

        Sanctum::actingAs($org, ['*'], 'organization');
        $response = $this->post('/api/v1/org/verification', $this->verificationData(['description' => null]), ['Accept' => 'application/json']);

        $response->assertStatus(422);
        $this->assertArrayHasKey('description', $response->json('errors'));
        $this->assertNull($org->fresh()->verification_submitted_at);
    }

    public function test_verification_is_refused_with_a_blank_description(): void
    {
        Storage::fake('local');
        $org = $this->org(['status' => 'pending']);

        Sanctum::actingAs($org, ['*'], 'organization');
        $response = $this->post('/api/v1/org/verification', $this->verificationData(['description' => '   ']), ['Accept' => 'application/json']);

        $response->assertStatus(422);
        $this->assertArrayHasKey('description', $response->json('errors'));
    }

    public function test_verification_with_a_description_is_accepted_and_saved(): void
    {
        Storage::fake('local');
        $org = $this->org(['status' => 'pending']);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->post('/api/v1/org/verification', $this->verificationData(['description' => 'We run student hackathons.']), ['Accept' => 'application/json'])
            ->assertOk();

        $this->assertSame('We run student hackathons.', $org->fresh()->description);
    }

    // ── Editing the profile ───────────────────────────────────

    public function test_the_description_cannot_be_emptied_when_editing_the_profile(): void
    {
        $org = $this->org(['description' => 'Old text']);

        Sanctum::actingAs($org, ['*'], 'organization');
        $response = $this->patchJson('/api/v1/org/profile', ['description' => '']);

        $response->assertStatus(422);
        $this->assertArrayHasKey('description', $response->json('errors'));
        $this->assertSame('Old text', $org->fresh()->description);
    }

    public function test_the_description_can_be_changed_when_editing_the_profile(): void
    {
        $org = $this->org(['description' => 'Old text']);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson('/api/v1/org/profile', ['description' => 'New text'])->assertOk();

        $this->assertSame('New text', $org->fresh()->description);
    }

    public function test_editing_other_fields_without_sending_the_description_keeps_it(): void
    {
        $org = $this->org(['description' => 'Keep me']);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson('/api/v1/org/profile', ['city' => 'Amman'])->assertOk();

        $fresh = $org->fresh();
        $this->assertSame('Keep me', $fresh->description);
        $this->assertSame('Amman', $fresh->city);
    }

    public function test_an_older_account_with_no_description_can_still_edit_other_fields(): void
    {
        $org = $this->org(['description' => null]);

        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson('/api/v1/org/profile', ['city' => 'Irbid'])->assertOk();

        $this->assertSame('Irbid', $org->fresh()->city);
    }

    // ── Helpers ───────────────────────────────────────────────

    private function org(array $overrides = []): Organization
    {
        return Organization::create($overrides + [
            'name' => 'Tech Org',
            'slug' => 'org-' . Str::lower(Str::random(5)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'type' => 'University',
            'status' => Organization::STATUS_APPROVED,
        ]);
    }

    private function verificationData(array $overrides = []): array
    {
        return $overrides + [
            'type' => 'University',
            'description' => 'We run events.',
            'representative_name' => 'Sara Ahmad',
            'representative_phone' => '0790000000',
            'document' => UploadedFile::fake()->create('license.pdf', 100, 'application/pdf'),
            'confirm_authority' => '1',
            'confirm_accuracy' => '1',
        ];
    }
}