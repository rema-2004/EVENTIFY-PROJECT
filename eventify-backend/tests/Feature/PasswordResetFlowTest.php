<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class PasswordResetFlowTest extends TestCase
{
    use RefreshDatabase;

    public function test_student_can_reset_password_and_login_with_new_password(): void
    {
        $user = User::factory()->create([
            'email' => 'student.reset@example.com',
            'password' => Hash::make('OldPassword123!'),
        ]);

        $this->postJson('/api/v1/forgot-password', [
            'email' => $user->email,
        ])->assertOk()->assertJsonPath('success', true);

        $token = Password::broker('users')->createToken($user);

        $this->postJson('/api/v1/reset-password', [
            'token' => $token,
            'email' => $user->email,
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])->assertOk()->assertJsonPath('success', true);

        $this->postJson('/api/v1/login', [
            'email' => $user->email,
            'password' => 'NewPassword123!',
        ])->assertOk()->assertJsonPath('success', true);
    }

    public function test_student_password_reset_rejects_invalid_token(): void
    {
        $user = User::factory()->create(['email' => 'student.bad@example.com']);

        $this->postJson('/api/v1/reset-password', [
            'token' => 'invalid-reset-token',
            'email' => $user->email,
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])->assertStatus(400);
    }

    public function test_organization_forgot_password_endpoint_works(): void
    {
        $org = Organization::create([
            'name' => 'Reset Org',
            'slug' => 'reset-org',
            'email' => 'org.reset@example.com',
            'password' => Hash::make('OldOrgPass123!'),
            'status' => Organization::STATUS_APPROVED,
        ]);

        $this->postJson('/api/v1/org/forgot-password', [
            'email' => $org->email,
        ])->assertOk()->assertJsonPath('success', true);
    }
}