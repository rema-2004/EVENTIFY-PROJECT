<?php

namespace Tests\Feature;

use App\Mail\EmailChangeConfirmMail;
use App\Models\Organization;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrgEmailLinkExpiryTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_email_change_link_lasts_about_60_minutes(): void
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
        ])->assertOk();

        Mail::assertSent(EmailChangeConfirmMail::class);

        $expires = Carbon::parse($org->fresh()->email_change_expires_at);

        $this->assertTrue(
            $expires->between(now()->addMinutes(59), now()->addMinutes(61)),
            'The confirmation link should expire about 60 minutes from now.'
        );
    }
}