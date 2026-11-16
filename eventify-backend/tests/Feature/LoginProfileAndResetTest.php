<?php

namespace Tests\Feature;

use App\Mail\PasswordResetMail;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class LoginProfileAndResetTest extends TestCase
{
    use RefreshDatabase;

    public function test_login_returns_profile_complete(): void
    {
        User::factory()->create(['email' => 'a@example.com', 'password' => bcrypt('Password123')]);

        $this->postJson('/api/v1/login', ['login' => 'a@example.com', 'password' => 'Password123'])
            ->assertOk()
            ->assertJsonPath('data.user.profile_complete', false);
    }

    public function test_register_returns_profile_complete(): void
    {
        $this->postJson('/api/v1/register', [
            'name' => 'Sara',
            'email' => 'sara@example.com',
            'password' => 'Password123',
            'password_confirmation' => 'Password123',
        ])->assertCreated()
            ->assertJsonPath('data.user.profile_complete', false);
    }

    public function test_student_can_reset_password_by_email_or_phone(): void
    {
        Mail::fake();
        $user = User::factory()->create(['email' => 'p@example.com', 'phone' => '0791234567']);

        $this->postJson('/api/v1/forgot-password', ['login' => 'p@example.com'])->assertOk();
        $this->postJson('/api/v1/forgot-password', ['login' => '0791234567'])->assertOk();
        $this->postJson('/api/v1/forgot-password', ['email' => 'p@example.com'])->assertOk();

        Mail::assertSent(PasswordResetMail::class, 3);
        $this->assertSame(1, DB::table('password_reset_tokens')->where('email', $user->email)->count());
    }

    public function test_unknown_login_gets_the_same_answer_and_no_mail(): void
    {
        Mail::fake();
        User::factory()->create(['email' => 'p@example.com', 'phone' => '0791234567']);

        $known = $this->postJson('/api/v1/forgot-password', ['login' => '0791234567']);
        $unknown = $this->postJson('/api/v1/forgot-password', ['login' => '0780000000']);

        $this->assertSame($known->status(), $unknown->status());
        $this->assertSame($known->json('message'), $unknown->json('message'));
        Mail::assertSent(PasswordResetMail::class, 1);
    }

    public function test_forgot_password_requires_an_identifier(): void
    {
        $this->postJson('/api/v1/forgot-password', [])->assertStatus(422);
    }

    public function test_organization_forgot_password_is_email_only(): void
    {
        Mail::fake();
        Organization::create([
            'name' => 'Org', 'slug' => 'org', 'email' => 'org@example.com',
            'phone' => '0791111111', 'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);

        $this->postJson('/api/v1/org/forgot-password', ['login' => '0791111111'])->assertStatus(422);
        $this->postJson('/api/v1/org/forgot-password', ['email' => 'org@example.com'])->assertOk();
        Mail::assertSent(PasswordResetMail::class, 1);
    }
}