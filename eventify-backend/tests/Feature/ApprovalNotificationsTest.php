<?php

namespace Tests\Feature;

use App\Mail\EventApprovedMail;
use App\Mail\EventRejectedMail;
use App\Mail\OrganizationApprovedMail;
use App\Mail\OrganizationRejectedMail;
use App\Models\Event;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ApprovalNotificationsTest extends TestCase
{
    use RefreshDatabase;

    private const REASON = 'The documents are unclear, please send a corrected request.';

    // -- Organization approved / rejected --------------------------

    public function test_approving_an_organization_sends_an_email_and_a_notification(): void
    {
        Mail::fake();
        $org = $this->makeOrganization(Organization::STATUS_PENDING);
        $this->actAsAdmin();

        $this->patchJson("/api/v1/admin/organizations/{$org->id}/approve")
            ->assertOk()
            ->assertJsonPath('success', true);

        Mail::assertSent(OrganizationApprovedMail::class, fn ($mail) => $mail->hasTo($org->email));

        $notification = $org->fresh()->notifications()->first();
        $this->assertNotNull($notification);
        $this->assertSame('organization_approved', $notification->data['kind']);
    }

    public function test_rejecting_an_organization_sends_an_email_and_a_notification_with_the_reason(): void
    {
        Mail::fake();
        $org = $this->makeOrganization(Organization::STATUS_PENDING);
        $this->actAsAdmin();

        $this->patchJson("/api/v1/admin/organizations/{$org->id}/reject", ['admin_notes' => self::REASON])
            ->assertOk();

        Mail::assertSent(OrganizationRejectedMail::class, fn ($mail) => $mail->hasTo($org->email));

        $notification = $org->fresh()->notifications()->first();
        $this->assertNotNull($notification);
        $this->assertSame('organization_rejected', $notification->data['kind']);
        $this->assertSame(self::REASON, $notification->data['reason']);
        $this->assertArrayHasKey('can_reapply', $notification->data);
    }

    public function test_an_organization_decision_is_kept_when_the_mail_server_is_down(): void
    {
        Mail::shouldReceive('to')->andThrow(new \RuntimeException('smtp down'));

        $approved = $this->makeOrganization(Organization::STATUS_PENDING);
        $rejected = $this->makeOrganization(Organization::STATUS_PENDING);
        $this->actAsAdmin();

        $this->patchJson("/api/v1/admin/organizations/{$approved->id}/approve")->assertOk();
        $this->patchJson("/api/v1/admin/organizations/{$rejected->id}/reject", ['admin_notes' => self::REASON])->assertOk();

        $this->assertSame(Organization::STATUS_APPROVED, $approved->fresh()->status);
        $this->assertSame(Organization::STATUS_REJECTED, $rejected->fresh()->status);

        // The in-app notification is still delivered.
        $this->assertSame('organization_approved', $approved->fresh()->notifications()->first()->data['kind']);
        $this->assertSame('organization_rejected', $rejected->fresh()->notifications()->first()->data['kind']);
    }

    public function test_a_blocked_organization_decision_sends_nothing(): void
    {
        Mail::fake();
        $org = $this->makeOrganization(Organization::STATUS_APPROVED);
        $this->actAsAdmin();

        $this->patchJson("/api/v1/admin/organizations/{$org->id}/approve")->assertStatus(422);

        Mail::assertNothingSent();
        $this->assertSame(0, $org->fresh()->notifications()->count());
    }

    // -- Event approved / rejected ---------------------------------

    public function test_approving_an_event_sends_an_email_and_a_notification(): void
    {
        Mail::fake();
        $org = $this->makeOrganization(Organization::STATUS_APPROVED);
        $event = $this->makeEvent($org, 'Spring Hackathon');
        $this->actAsAdmin();

        $this->patchJson("/api/v1/admin/events/{$event->slug}/approve")
            ->assertOk();

        Mail::assertSent(EventApprovedMail::class, fn ($mail) => $mail->hasTo($org->email));

        $notification = $org->fresh()->notifications()->first();
        $this->assertNotNull($notification);
        $this->assertSame('event_approved', $notification->data['kind']);
        $this->assertSame('Spring Hackathon', $notification->data['event_title']);
        $this->assertSame($event->slug, $notification->data['event_slug']);
    }

    public function test_rejecting_an_event_sends_an_email_and_a_notification_with_the_reason(): void
    {
        Mail::fake();
        $org = $this->makeOrganization(Organization::STATUS_APPROVED);
        $event = $this->makeEvent($org, 'Spring Hackathon');
        $this->actAsAdmin();

        $this->patchJson("/api/v1/admin/events/{$event->slug}/reject", ['admin_notes' => self::REASON])
            ->assertOk();

        Mail::assertSent(EventRejectedMail::class, fn ($mail) => $mail->hasTo($org->email));

        $notification = $org->fresh()->notifications()->first();
        $this->assertNotNull($notification);
        $this->assertSame('event_rejected', $notification->data['kind']);
        $this->assertSame(self::REASON, $notification->data['reason']);
        $this->assertSame('Spring Hackathon', $notification->data['event_title']);
    }

    public function test_an_event_decision_is_kept_when_the_mail_server_is_down(): void
    {
        Mail::shouldReceive('to')->andThrow(new \RuntimeException('smtp down'));

        $org = $this->makeOrganization(Organization::STATUS_APPROVED);
        $approved = $this->makeEvent($org, 'Approved One');
        $rejected = $this->makeEvent($org, 'Rejected One');
        $this->actAsAdmin();

        $this->patchJson("/api/v1/admin/events/{$approved->slug}/approve")->assertOk();
        $this->patchJson("/api/v1/admin/events/{$rejected->slug}/reject", ['admin_notes' => self::REASON])->assertOk();

        $this->assertSame(Event::STATUS_PUBLISHED, $approved->fresh()->status);
        $this->assertSame(Event::STATUS_REJECTED, $rejected->fresh()->status);
        $this->assertSame(2, $org->fresh()->notifications()->count());
    }

    public function test_the_organization_sees_the_notification_in_its_own_list(): void
    {
        Mail::fake();
        $org = $this->makeOrganization(Organization::STATUS_APPROVED);
        $event = $this->makeEvent($org, 'Spring Hackathon');
        $this->actAsAdmin();

        $this->patchJson("/api/v1/admin/events/{$event->slug}/approve")->assertOk();

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->getJson('/api/v1/org/notifications')
            ->assertOk()
            ->assertJsonFragment(['kind' => 'event_approved']);
    }

    // -- Helpers ---------------------------------------------------

    private function actAsAdmin(): User
    {
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
        Sanctum::actingAs($admin);

        return $admin;
    }

    private function makeOrganization(string $status): Organization
    {
        return Organization::create([
            'name' => 'Org ' . Str::random(4),
            'slug' => 'org-' . Str::lower(Str::random(8)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'type' => Organization::TYPE_COMPANY,
            'status' => $status,
        ]);
    }

    private function makeEvent(Organization $org, string $title): Event
    {
        return Event::create([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test event.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_PENDING_REVIEW,
        ]);
    }
}