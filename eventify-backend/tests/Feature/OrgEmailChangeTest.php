<?php

namespace Tests\Feature;

use App\Mail\EmailChangeConfirmMail;
use App\Mail\EmailChangeNoticeMail;
use App\Models\Organization;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrgEmailChangeTest extends TestCase
{
    use RefreshDatabase;

    private function org(array $o = []): Organization
    {
        return Organization::create(array_merge([
            'name' => 'Test Organization',
            'slug' => 'test-organization',
            'email' => 'org@example.com',
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ], $o));
    }

    private function request(Organization $org, string $new): string
    {
        Mail::fake();
        Sanctum::actingAs($org, ['*'], 'organization');
        $this->patchJson('/api/v1/org/profile', ['email' => $new, 'current_password' => 'Password123'])->assertOk();

        $link = '';
        Mail::assertSent(EmailChangeConfirmMail::class, function ($m) use (&$link) {
            $link = $m->confirmLink;
            return true;
        });
        parse_str(parse_url($link, PHP_URL_QUERY), $q);

        return $q['token'];
    }

    public function test_new_email_stays_pending_and_both_addresses_are_mailed(): void
    {
        $org = $this->org();
        $this->request($org, 'new@example.com');

        $this->assertSame('org@example.com', $org->fresh()->email);
        $this->assertSame('new@example.com', $org->fresh()->pending_email);
        Mail::assertSent(EmailChangeConfirmMail::class, fn ($m) => $m->hasTo('new@example.com'));
        Mail::assertSent(EmailChangeNoticeMail::class, fn ($m) => $m->hasTo('org@example.com'));
    }

    public function test_confirming_the_link_changes_the_email_once(): void
    {
        $org = $this->org();
        $token = $this->request($org, 'new@example.com');

        $this->postJson('/api/v1/org/email/confirm', ['token' => $token])
            ->assertOk()
            ->assertJsonPath('data.email', 'new@example.com')
            ->assertJsonPath('data.pending_email', null);

        $this->postJson('/api/v1/org/email/confirm', ['token' => $token])->assertStatus(422);
    }

    public function test_bad_or_expired_token_is_rejected(): void
    {
        $org = $this->org();
        $token = $this->request($org, 'new@example.com');

        $this->postJson('/api/v1/org/email/confirm', ['token' => 'nope'])->assertStatus(422);
        $this->postJson('/api/v1/org/email/confirm', [])->assertStatus(422);

        $org->forceFill(['email_change_expires_at' => now()->subMinute()])->save();
        $this->postJson('/api/v1/org/email/confirm', ['token' => $token])->assertStatus(422);
        $this->assertSame('org@example.com', $org->fresh()->email);
    }

    public function test_address_taken_while_pending_is_refused(): void
    {
        $org = $this->org();
        $token = $this->request($org, 'new@example.com');
        $this->org(['slug' => 'other', 'email' => 'new@example.com']);

        $this->postJson('/api/v1/org/email/confirm', ['token' => $token])->assertStatus(422);
        $this->assertSame('org@example.com', $org->fresh()->email);
        $this->assertNull($org->fresh()->pending_email);
    }

    public function test_sending_the_current_email_again_cancels_the_pending_change(): void
    {
        $org = $this->org();
        $token = $this->request($org, 'new@example.com');

        $this->patchJson('/api/v1/org/profile', ['email' => 'org@example.com'])
            ->assertOk()
            ->assertJsonPath('data.pending_email', null);

        $fresh = $org->fresh();
        $this->assertNull($fresh->pending_email);
        $this->assertNull($fresh->email_change_token);

        // The old link no longer works.
        $this->postJson('/api/v1/org/email/confirm', ['token' => $token])->assertStatus(422);
        $this->assertSame('org@example.com', $fresh->email);
    }
}