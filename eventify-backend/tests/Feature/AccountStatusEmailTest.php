<?php

namespace Tests\Feature;

use App\Mail\AccountStatusMail;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AccountStatusEmailTest extends TestCase
{
    use RefreshDatabase;

    public function test_suspending_a_student_emails_them_the_reason(): void
    {
        Mail::fake();

        $student = User::factory()->create(['email' => 'sara@example.com']);
        $student->createToken('t');

        Sanctum::actingAs($this->makeAdmin());
        $this->patchJson("/api/v1/admin/users/{$student->id}/suspend", ['reason' => 'Repeated spam'])->assertOk();

        Mail::assertSent(AccountStatusMail::class, fn ($mail) => $mail->hasTo('sara@example.com')
            && $mail->status === User::STATUS_SUSPENDED
            && $mail->reason === 'Repeated spam');
        Mail::assertSent(AccountStatusMail::class, 1);
    }

    public function test_banning_a_student_emails_them_the_reason(): void
    {
        Mail::fake();

        $student = User::factory()->create(['email' => 'omar@example.com']);

        Sanctum::actingAs($this->makeAdmin());
        $this->patchJson("/api/v1/admin/users/{$student->id}/ban", ['reason' => 'Fake registrations'])->assertOk();

        Mail::assertSent(AccountStatusMail::class, fn ($mail) => $mail->hasTo('omar@example.com')
            && $mail->status === User::STATUS_BANNED
            && $mail->reason === 'Fake registrations');
    }

    public function test_activating_a_student_emails_them_without_a_reason(): void
    {
        Mail::fake();

        $student = User::factory()->create(['status' => User::STATUS_SUSPENDED, 'email' => 'lina@example.com']);

        Sanctum::actingAs($this->makeAdmin());
        $this->patchJson("/api/v1/admin/users/{$student->id}/activate")->assertOk();

        Mail::assertSent(AccountStatusMail::class, fn ($mail) => $mail->hasTo('lina@example.com')
            && $mail->status === User::STATUS_ACTIVE
            && $mail->reason === null);
    }

    public function test_a_mail_failure_does_not_break_the_suspension(): void
    {
        Mail::shouldReceive('to')->andThrow(new \RuntimeException('smtp is down'));

        $student = User::factory()->create();
        $student->createToken('t');

        Sanctum::actingAs($this->makeAdmin());
        $this->patchJson("/api/v1/admin/users/{$student->id}/suspend", ['reason' => 'Repeated spam'])->assertOk();

        $this->assertSame(User::STATUS_SUSPENDED, $student->fresh()->status);
        $this->assertSame(0, $student->tokens()->count());
    }

    public function test_a_mail_failure_does_not_break_the_activation(): void
    {
        Mail::shouldReceive('to')->andThrow(new \RuntimeException('smtp is down'));

        $student = User::factory()->create(['status' => User::STATUS_BANNED]);

        Sanctum::actingAs($this->makeAdmin());
        $this->patchJson("/api/v1/admin/users/{$student->id}/activate")->assertOk();

        $this->assertSame(User::STATUS_ACTIVE, $student->fresh()->status);
    }

    public function test_nothing_is_sent_when_the_action_is_refused(): void
    {
        Mail::fake();

        $active = User::factory()->create();
        $banned = User::factory()->create(['status' => User::STATUS_BANNED]);
        $otherAdmin = $this->makeAdmin();

        Sanctum::actingAs($this->makeAdmin());

        // Already active, already banned, an admin account, a missing reason.
        $this->patchJson("/api/v1/admin/users/{$active->id}/activate")->assertStatus(422);
        $this->patchJson("/api/v1/admin/users/{$banned->id}/ban", ['reason' => 'Again'])->assertStatus(422);
        $this->patchJson("/api/v1/admin/users/{$otherAdmin->id}/suspend", ['reason' => 'Not allowed'])->assertStatus(403);
        $this->patchJson("/api/v1/admin/users/{$active->id}/suspend", [])->assertStatus(422);

        Mail::assertNothingSent();
    }

    public function test_a_student_cannot_trigger_the_emails(): void
    {
        Mail::fake();

        $student = User::factory()->create();
        $other = User::factory()->create();

        Sanctum::actingAs($student);
        $this->patchJson("/api/v1/admin/users/{$other->id}/suspend", ['reason' => 'Nope'])->assertStatus(403);

        Mail::assertNothingSent();
    }

    public function test_the_wording_follows_the_status(): void
    {
        $suspended = (new AccountStatusMail('Sara', User::STATUS_SUSPENDED, 'Repeated spam'))->render();
        $this->assertStringContainsString('has been suspended', $suspended);
        $this->assertStringContainsString('Hello Sara', $suspended);
        $this->assertStringContainsString('Repeated spam', $suspended);

        $banned = (new AccountStatusMail('Sara', User::STATUS_BANNED, 'Fake registrations'))->render();
        $this->assertStringContainsString('has been banned', $banned);
        $this->assertStringContainsString('Fake registrations', $banned);

        $active = (new AccountStatusMail('Sara', User::STATUS_ACTIVE))->render();
        $this->assertStringContainsString('active again', $active);
        $this->assertStringNotContainsString('Here is the reason', $active);
    }

    public function test_the_reason_is_escaped_in_the_email(): void
    {
        $html = (new AccountStatusMail('Sara', User::STATUS_SUSPENDED, '<script>alert(1)</script>'))->render();

        $this->assertStringNotContainsString('<script>alert(1)</script>', $html);
        $this->assertStringContainsString('&lt;script&gt;', $html);
    }

    public function test_the_subject_follows_the_status(): void
    {
        $this->assertSame(
            'Your Eventify account has been suspended',
            (new AccountStatusMail('Sara', User::STATUS_SUSPENDED, 'x'))->envelope()->subject
        );
        $this->assertSame(
            'Your Eventify account has been banned',
            (new AccountStatusMail('Sara', User::STATUS_BANNED, 'x'))->envelope()->subject
        );
        $this->assertSame(
            'Your Eventify account is active again',
            (new AccountStatusMail('Sara', User::STATUS_ACTIVE))->envelope()->subject
        );
    }

    private function makeAdmin(): User
    {
        return User::factory()->create(['role' => User::ROLE_ADMIN]);
    }
}