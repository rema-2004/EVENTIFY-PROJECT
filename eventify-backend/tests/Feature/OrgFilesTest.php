<?php

namespace Tests\Feature;

use App\Models\Organization;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrgFilesTest extends TestCase
{
    use RefreshDatabase;

    private function org(string $status = Organization::STATUS_PENDING): Organization
    {
        return Organization::create([
            'name' => 'Test Organization',
            'slug' => 'test-organization',
            'email' => 'org@example.com',
            'password' => 'Password123',
            'status' => $status,
        ]);
    }

    private function png(string $name, int $padding = 0): UploadedFile
    {
        $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');

        return UploadedFile::fake()->createWithContent($name, $png . str_repeat("\0", $padding));
    }

    private function pdf(string $name = 'license.pdf'): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
    }

    public function test_logo_can_be_uploaded_replaced_and_removed_in_any_status(): void
    {
        Storage::fake('public');
        $org = $this->org(Organization::STATUS_APPROVED);
        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/profile/logo', ['image' => $this->png('a.png')])
            ->assertOk()
            ->assertJsonPath('data.can_change_license', false);
        $first = $org->fresh()->logo;
        Storage::disk('public')->assertExists($first);

        $this->postJson('/api/v1/org/profile/logo', ['image' => $this->png('b.png')])->assertOk();
        Storage::disk('public')->assertMissing($first);

        $this->deleteJson('/api/v1/org/profile/logo')->assertOk();
        $this->assertNull($org->fresh()->logo);
    }

    public function test_bad_logos_are_refused(): void
    {
        Storage::fake('public');
        Sanctum::actingAs($this->org(), ['*'], 'organization');

        $this->postJson('/api/v1/org/profile/logo', [])->assertStatus(422);
        $this->postJson('/api/v1/org/profile/logo', ['image' => $this->png('big.png', 3 * 1024 * 1024)])->assertStatus(422);
        $this->postJson('/api/v1/org/profile/logo', ['image' => $this->pdf()])->assertStatus(422);
    }

    public function test_a_pending_organization_can_upload_and_replace_its_license(): void
    {
        Storage::fake('local');
        $org = $this->org();
        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/profile/license', ['license' => $this->pdf()])
            ->assertOk()
            ->assertJsonPath('data.has_license_document', true)
            ->assertJsonPath('data.can_change_license', true);

        $first = $org->fresh()->license_document;
        Storage::disk('local')->assertExists($first);

        $this->postJson('/api/v1/org/profile/license', ['license' => $this->pdf('second.pdf')])->assertOk();
        Storage::disk('local')->assertMissing($first);

        $this->get('/api/v1/org/profile/license')->assertOk();

        // Every upload is logged as a sensitive event.
        $logs = \App\Models\AuditLog::where('action', 'Uploaded Organization License')->get();
        $this->assertCount(2, $logs);
        $this->assertTrue($logs->every(fn ($log) => (bool) $log->is_sensitive));
        $this->assertSame($org->id, $logs->first()->actor_id);
    }

    public function test_the_license_must_be_a_pdf(): void
    {
        Storage::fake('local');
        Sanctum::actingAs($this->org(), ['*'], 'organization');

        $this->postJson('/api/v1/org/profile/license', [])->assertStatus(422);
        $this->postJson('/api/v1/org/profile/license', ['license' => $this->png('license.png')])->assertStatus(422);
    }

    public function test_an_approved_organization_cannot_change_its_license(): void
    {
        Storage::fake('local');
        $org = $this->org(Organization::STATUS_APPROVED);
        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/profile/license', ['license' => $this->pdf()])->assertStatus(403);
        $this->assertNull($org->fresh()->license_document);
    }

    public function test_downloading_without_a_license_is_404(): void
    {
        Storage::fake('local');
        Sanctum::actingAs($this->org(), ['*'], 'organization');

        $this->getJson('/api/v1/org/profile/license')->assertStatus(404);
    }

    public function test_file_routes_need_an_organization_login(): void
    {
        $this->postJson('/api/v1/org/profile/logo', [])->assertStatus(401);
        $this->postJson('/api/v1/org/profile/license', [])->assertStatus(401);
    }
}