<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminDeletedUserLoginTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_deleted_user_can_no_longer_log_in(): void
    {
        $student = User::factory()->create([
            'email' => 'gone@example.com',
            'password' => 'Password123',
        ]);
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);

        // Login works before the delete, so the check below is meaningful.
        $this->postJson('/api/v1/login', [
            'login' => 'gone@example.com',
            'password' => 'Password123',
        ])->assertStatus(200);

        Sanctum::actingAs($admin);
        $this->deleteJson("/api/v1/admin/users/{$student->id}")->assertOk();

        $this->postJson('/api/v1/login', [
            'login' => 'gone@example.com',
            'password' => 'Password123',
        ])->assertStatus(401);
    }
}