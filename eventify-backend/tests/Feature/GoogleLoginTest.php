<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class GoogleLoginTest extends TestCase
{
    use RefreshDatabase;

    private const CLIENT_ID = 'test-client-id.apps.googleusercontent.com';

    protected function setUp(): void
    {
        parent::setUp();

        config()->set('services.google.client_id', self::CLIENT_ID);
    }

    public function test_new_user_is_created_from_a_valid_google_credential(): void
    {
        $this->fakeTokenInfo([
            'sub' => 'google-123',
            'email' => 'newuser@gmail.com',
            'email_verified' => 'true',
            'name' => 'New User',
            'aud' => self::CLIENT_ID,
        ]);

        $response = $this->postJson('/api/v1/auth/google', [
            'credential' => 'fake-id-token',
        ])->assertOk();

        $this->assertSame('newuser@gmail.com', $response->json('data.user.email'));
        $this->assertSame('New User', $response->json('data.user.name'));
        $this->assertNotEmpty($response->json('data.token'));

        $user = User::where('email', 'newuser@gmail.com')->firstOrFail();
        $this->assertSame('google-123', $user->google_id);
        $this->assertSame(User::PROVIDER_GOOGLE, $user->provider);
        $this->assertNull($user->password);
        $this->assertSame(User::STATUS_ACTIVE, $user->status);
    }

    public function test_existing_local_user_is_linked_to_google(): void
    {
        $existing = User::factory()->create([
            'email' => 'linked@example.com',
            'name' => 'Linked User',
            'password' => bcrypt('Password123'),
            'google_id' => null,
            'provider' => User::PROVIDER_LOCAL,
        ]);

        $this->fakeTokenInfo([
            'sub' => 'google-456',
            'email' => 'linked@example.com',
            'email_verified' => 'true',
            'name' => 'Linked User',
            'aud' => self::CLIENT_ID,
        ]);

        $this->postJson('/api/v1/auth/google', [
            'credential' => 'fake-id-token',
        ])->assertOk();

        $existing->refresh();
        $this->assertSame('google-456', $existing->google_id);
        $this->assertSame(User::PROVIDER_GOOGLE, $existing->provider);
    }

    public function test_existing_google_user_logs_in_without_creating_a_duplicate(): void
    {
        $user = User::factory()->create([
            'email' => 'existing@gmail.com',
            'google_id' => 'google-789',
            'provider' => User::PROVIDER_GOOGLE,
            'password' => null,
        ]);

        $this->fakeTokenInfo([
            'sub' => 'google-789',
            'email' => 'existing@gmail.com',
            'email_verified' => 'true',
            'name' => 'Existing',
            'aud' => self::CLIENT_ID,
        ]);

        $this->postJson('/api/v1/auth/google', [
            'credential' => 'fake-id-token',
        ])->assertOk();

        $this->assertSame(1, User::where('email', 'existing@gmail.com')->count());
        $this->assertSame($user->id, User::where('email', 'existing@gmail.com')->value('id'));
    }

    public function test_suspended_user_is_refused(): void
    {
        User::factory()->create([
            'email' => 'suspended@gmail.com',
            'google_id' => 'google-s',
            'provider' => User::PROVIDER_GOOGLE,
            'status' => User::STATUS_SUSPENDED,
            'password' => null,
        ]);

        $this->fakeTokenInfo([
            'sub' => 'google-s',
            'email' => 'suspended@gmail.com',
            'email_verified' => 'true',
            'aud' => self::CLIENT_ID,
        ]);

        $this->postJson('/api/v1/auth/google', [
            'credential' => 'fake-id-token',
        ])->assertStatus(403);
    }

    public function test_invalid_google_credential_is_refused(): void
    {
        Http::fake([
            'oauth2.googleapis.com/tokeninfo*' => Http::response(['error' => 'invalid_token'], 400),
        ]);

        $this->postJson('/api/v1/auth/google', [
            'credential' => 'bogus-token',
        ])->assertStatus(401);
    }

    public function test_wrong_audience_is_refused(): void
    {
        $this->fakeTokenInfo([
            'sub' => 'google-x',
            'email' => 'x@example.com',
            'email_verified' => 'true',
            'aud' => 'some-other-client-id',
        ]);

        $this->postJson('/api/v1/auth/google', [
            'credential' => 'fake-id-token',
        ])->assertStatus(401);
    }

    public function test_unverified_email_is_refused(): void
    {
        $this->fakeTokenInfo([
            'sub' => 'google-u',
            'email' => 'unverified@example.com',
            'email_verified' => 'false',
            'aud' => self::CLIENT_ID,
        ]);

        $this->postJson('/api/v1/auth/google', [
            'credential' => 'fake-id-token',
        ])->assertStatus(403);
    }

    public function test_missing_credential_returns_validation_error(): void
    {
        $this->postJson('/api/v1/auth/google', [])->assertStatus(422);
    }

    // -- Helpers ---------------------------------------------------

    /**
     * @param  array<string, mixed>  $payload
     */
    private function fakeTokenInfo(array $payload): void
    {
        Http::fake([
            'oauth2.googleapis.com/tokeninfo*' => Http::response($payload, 200),
        ]);
    }
}