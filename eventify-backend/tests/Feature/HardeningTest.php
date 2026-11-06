<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class HardeningTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_login_flood_does_not_lock_the_same_ip_out_of_other_endpoints(): void
    {
        config(['eventify.auth_throttle_per_minute' => 2]);

        for ($i = 0; $i < 2; $i++) {
            $this->postJson('/api/v1/login', ['email' => 'x@example.com', 'password' => 'wrong'])->assertStatus(401);
        }
        $this->postJson('/api/v1/login', ['email' => 'x@example.com', 'password' => 'wrong'])->assertStatus(429);

        // Another endpoint still has its own allowance.
        $this->postJson('/api/v1/forgot-password', ['email' => 'x@example.com'])->assertOk();
    }

    public function test_forgot_password_answers_the_same_when_the_mail_server_is_down(): void
    {
        User::factory()->create(['email' => 'real@example.com']);

        Mail::shouldReceive('to')->andThrow(new \RuntimeException('SMTP down'));

        $known = $this->postJson('/api/v1/forgot-password', ['email' => 'real@example.com']);
        $unknown = $this->postJson('/api/v1/forgot-password', ['email' => 'nobody@example.com']);

        $known->assertOk();
        $unknown->assertOk();
        $this->assertSame($unknown->json('message'), $known->json('message'));
    }

    public function test_organization_forgot_password_also_survives_a_mail_failure(): void
    {
        Organization::create([
            'name' => 'Org',
            'slug' => 'org',
            'email' => 'org@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);

        Mail::shouldReceive('to')->andThrow(new \RuntimeException('SMTP down'));

        $this->postJson('/api/v1/org/forgot-password', ['email' => 'org@example.com'])->assertOk();
    }
}