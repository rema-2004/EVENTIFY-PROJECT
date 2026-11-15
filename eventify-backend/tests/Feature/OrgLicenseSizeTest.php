<?php

namespace Tests\Feature;

use App\Models\Organization;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrgLicenseSizeTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_license_larger_than_10_mb_is_refused(): void
    {
        Storage::fake('local');

        $org = Organization::create([
            'name' => 'Test Organization',
            'slug' => 'test-organization',
            'email' => 'org@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_PENDING,
        ]);
        Sanctum::actingAs($org, ['*'], 'organization');

        // A real PDF header, so the only thing wrong with the file is its size.
        $big = UploadedFile::fake()->createWithContent(
            'big.pdf',
            "%PDF-1.4\n" . str_repeat('0', 11 * 1024 * 1024) . "\n%%EOF"
        );

        $this->postJson('/api/v1/org/profile/license', ['license' => $big])
            ->assertStatus(422)
            ->assertJsonPath('errors.license.0', 'The license must not be larger than 10 MB.');

        $this->assertNull($org->fresh()->license_document);
    }
}