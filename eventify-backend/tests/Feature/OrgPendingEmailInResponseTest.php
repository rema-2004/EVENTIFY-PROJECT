<?php

namespace Tests\Feature;

use App\Models\Organization;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrgPendingEmailInResponseTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_profile_response_shows_the_pending_email(): void
    {
        Mail::fake();

        $org = Organization::create([
            'name' => 'Test Organization',
            'slug' => 'test-organization',
            'email' => 'org@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);
        Sanctum::actingAs($org, ['*'], 'organization');

        $this->patchJson('/api/v1/org/profile', [
            'email' => 'new@example.com',
            'current_password' => 'Password123',
        ])
            ->assertOk()
            ->assertJsonPath('data.email', 'org@example.com')
            ->assertJsonPath('data.pending_email', 'new@example.com');
    }
}