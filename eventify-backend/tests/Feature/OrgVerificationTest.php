<?php

namespace Tests\Feature;

use App\Mail\OrganizationRejectedMail;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrgVerificationTest extends TestCase
{
    use RefreshDatabase;

    private function register(array $overrides = [])
    {
        return $this->postJson('/api/v1/org/register', array_merge([
            'name' => 'Acme University',
            'email' => 'acme@example.com',
            'password' => 'Password123',
            'password_confirmation' => 'Password123',
        ], $overrides));
    }

    private function pdf(string $name = 'doc.pdf'): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'type' => 'University',
            'description' => 'We organize student events and competitions.',
            'representative_name' => 'Sara Ali',
            'representative_phone' => '0791234567',
            'document' => $this->pdf(),
            'confirm_authority' => true,
            'confirm_accuracy' => true,
        ], $overrides);
    }

    /** Registers and returns the sign-up token. */
    private function signUp(array $overrides = []): string
    {
        return $this->register($overrides)->assertStatus(201)->json('data.token');
    }

    private function submit(string $token, array $overrides = [])
    {
        return $this->withToken($token)->post('/api/v1/org/verification', $this->payload($overrides), ['Accept' => 'application/json']);
    }

    private function admin(): User
    {
        return User::factory()->create(['role' => 'admin']);
    }

    public function test_the_full_flow_ends_with_a_pending_organization_that_cannot_log_in(): void
    {
        Storage::fake('local');
        $token = $this->signUp();

        $this->submit($token, ['representative_title' => null])
            ->assertOk()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonMissingPath('data.representative_name')
            ->assertJsonMissingPath('data.representative_phone');

        $org = Organization::where('email', 'acme@example.com')->first();
        $this->assertNotNull($org->verification_submitted_at);
        $this->assertNotNull($org->authority_confirmed_at);
        $this->assertNotNull($org->accuracy_confirmed_at);
        $this->assertSame('University', $org->type);
        $this->assertSame('We organize student events and competitions.', $org->description);
        $this->assertSame('Sara Ali', $org->representative_name);
        $this->assertSame('0791234567', $org->representative_phone);
        $this->assertCount(1, $org->documents);
        Storage::disk('local')->assertExists($org->documents->first()->path);

        // The sign-up token is revoked, and login stays closed until approval.
        $this->assertSame(0, $org->tokens()->count());
        $this->postJson('/api/v1/org/login', ['email' => 'acme@example.com', 'password' => 'Password123'])
            ->assertStatus(403)
            ->assertJsonPath('message', 'Your organization is under review. We will email you once a decision is made.');
    }

    public function test_the_signup_token_only_works_for_verification(): void
    {
        $token = $this->signUp();

        $this->withToken($token)->getJson('/api/v1/org/me')->assertStatus(403);
        $this->withToken($token)->getJson('/api/v1/org/events')->assertStatus(403);
    }

    public function test_verification_is_validated(): void
    {
        Storage::fake('local');
        $token = $this->signUp();

        $this->submit($token, ['representative_name' => ''])->assertStatus(422);
        $this->submit($token, ['representative_phone' => ''])->assertStatus(422);
        $this->submit($token, ['description' => ''])->assertStatus(422);
        $this->submit($token, ['type' => 'Bakery'])->assertStatus(422);
        $this->submit($token, ['type' => ''])->assertStatus(422);
        $this->submit($token, ['confirm_authority' => false])->assertStatus(422);
        $this->submit($token, ['confirm_accuracy' => false])->assertStatus(422);
        $this->submit($token, ['document' => UploadedFile::fake()->create('a.png', 10, 'image/png')])->assertStatus(422);
        $this->submit($token, ['document' => UploadedFile::fake()->create('big.pdf', 11 * 1024, 'application/pdf')])->assertStatus(422);

        $this->assertNull(Organization::first()->verification_submitted_at);
    }

    public function test_the_type_chosen_at_registration_is_enough(): void
    {
        Storage::fake('local');
        $token = $this->signUp(['type' => 'NGO']);

        $payload = $this->payload();
        unset($payload['type']);

        $this->withToken($token)->post('/api/v1/org/verification', $payload, ['Accept' => 'application/json'])->assertOk();
        $this->assertSame('NGO', Organization::first()->type);
    }

    public function test_it_cannot_be_submitted_twice(): void
    {
        Storage::fake('local');
        $org = Organization::create([
            'name' => 'Acme', 'slug' => 'acme', 'email' => 'acme@example.com', 'password' => 'Password123',
            'status' => 'pending', 'verification_submitted_at' => now(),
        ]);
        Sanctum::actingAs($org, ['verification'], 'organization');

        $this->post('/api/v1/org/verification', $this->payload(), ['Accept' => 'application/json'])->assertStatus(409);
    }

    public function test_an_unfinished_registration_cannot_log_in_and_is_replaced_by_registering_again(): void
    {
        $this->signUp();

        $this->postJson('/api/v1/org/login', ['email' => 'acme@example.com', 'password' => 'Password123'])
            ->assertStatus(403);

        $this->register(['name' => 'Acme New', 'password' => 'Another1234', 'password_confirmation' => 'Another1234'])
            ->assertStatus(201)
            ->assertJsonPath('data.organization.name', 'Acme New');

        $this->assertSame(1, Organization::count());
        $this->assertTrue(\Hash::check('Another1234', Organization::first()->password));
    }

    public function test_a_pending_or_approved_email_cannot_register_again(): void
    {
        Storage::fake('local');
        $this->submit($this->signUp());

        $this->register()->assertStatus(422)->assertJsonPath('errors.email.0', 'This email is already registered.');
    }

    public function test_a_rejected_organization_gets_the_reason_and_one_retry(): void
    {
        Storage::fake('local');
        Mail::fake();
        Sanctum::actingAs($this->admin());

        $this->submit($this->signUp());
        $org = Organization::first();

        $this->patchJson("/api/v1/admin/organizations/{$org->id}/reject", ['admin_notes' => 'The document is unreadable.'])
            ->assertOk();

        $org->refresh();
        $this->assertSame(1, $org->rejection_count);
        $this->assertSame('The document is unreadable.', $org->admin_notes);
        Mail::assertSent(OrganizationRejectedMail::class, fn ($m) => $m->hasTo('acme@example.com') && $m->canReapply);

        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/org/login', ['email' => 'acme@example.com', 'password' => 'Password123'])
            ->assertStatus(403);
        $this->assertStringContainsString('The document is unreadable.', $this->postJson('/api/v1/org/login', ['email' => 'acme@example.com', 'password' => 'Password123'])->json('message'));

        // First retry: allowed, starts clean but keeps the counter.
        $token = $this->register()->assertStatus(201)->json('data.token');
        $org->refresh();
        $this->assertSame('pending', $org->status);
        $this->assertNull($org->admin_notes);
        $this->assertNull($org->verification_submitted_at);
        $this->assertSame(0, $org->documents()->count());
        $this->assertSame(1, $org->rejection_count);

        $this->submit($token)->assertOk();

        // Second rejection blocks the email.
        $this->flushHeaders();
        Sanctum::actingAs($this->admin());
        $this->patchJson("/api/v1/admin/organizations/{$org->id}/reject", ['admin_notes' => 'Still not valid.'])->assertOk();
        $this->assertSame(2, $org->fresh()->rejection_count);
        Mail::assertSent(OrganizationRejectedMail::class, fn ($m) => ! $m->canReapply);

        $this->register()->assertStatus(422)
            ->assertJsonPath('errors.email.0', 'This email can no longer be used to register an organization.');
        $this->assertStringContainsString('can no longer be used', $this->postJson('/api/v1/org/login', ['email' => 'acme@example.com', 'password' => 'Password123'])->json('message'));
    }

    public function test_an_approved_organization_logs_in_normally(): void
    {
        Storage::fake('local');
        Sanctum::actingAs($this->admin());
        $this->submit($this->signUp());
        $org = Organization::first();

        $this->patchJson("/api/v1/admin/organizations/{$org->id}/approve")->assertOk();
        $this->app['auth']->forgetGuards();

        $this->postJson('/api/v1/org/login', ['email' => 'acme@example.com', 'password' => 'Password123'])
            ->assertOk()
            ->assertJsonPath('data.organization.status', 'approved');
    }
}