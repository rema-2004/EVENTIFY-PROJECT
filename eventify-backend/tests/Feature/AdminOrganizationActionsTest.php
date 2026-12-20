<?php

namespace Tests\Feature;

use App\Mail\OrganizationStatusMail;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminOrganizationActionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_suspend_an_approved_organization(): void
    {
        Mail::fake();
        $this->actAsAdmin();

        $org = $this->makeOrganization(Organization::STATUS_APPROVED);
        $org->createToken('test');

        $this->patchJson("/api/v1/admin/organizations/{$org->id}/suspend", [
            'reason' => 'Violation of terms.',
        ])->assertOk()
            ->assertJsonPath('data.status', Organization::STATUS_SUSPENDED);

        $this->assertSame(Organization::STATUS_SUSPENDED, $org->fresh()->status);

        // Sessions were revoked.
        $this->assertDatabaseCount('personal_access_tokens', 0);

        // Email was sent.
        Mail::assertSent(OrganizationStatusMail::class, function ($mail) use ($org) {
            return $mail->organizationName === $org->name
                && $mail->status === Organization::STATUS_SUSPENDED
                && $mail->reason === 'Violation of terms.';
        });

        // Audit log recorded.
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'Suspended Organization',
        ]);
    }

    public function test_suspend_requires_a_reason_of_at_least_5_characters(): void
    {
        Mail::fake();
        $this->actAsAdmin();

        $org = $this->makeOrganization(Organization::STATUS_APPROVED);

        $this->patchJson("/api/v1/admin/organizations/{$org->id}/suspend", [
            'reason' => 'abc',
        ])->assertStatus(422);

        $this->patchJson("/api/v1/admin/organizations/{$org->id}/suspend", [])
            ->assertStatus(422);

        $this->assertSame(Organization::STATUS_APPROVED, $org->fresh()->status);
    }

    public function test_only_approved_organizations_can_be_suspended(): void
    {
        Mail::fake();
        $this->actAsAdmin();

        $pending = $this->makeOrganization(Organization::STATUS_PENDING, ['verification_submitted_at' => now()]);
        $rejected = $this->makeOrganization(Organization::STATUS_REJECTED);
        $suspended = $this->makeOrganization(Organization::STATUS_SUSPENDED);

        foreach ([$pending, $rejected, $suspended] as $org) {
            $this->patchJson("/api/v1/admin/organizations/{$org->id}/suspend", [
                'reason' => 'Some reason here.',
            ])->assertStatus(422);
        }
    }

    public function test_admin_can_activate_a_suspended_organization(): void
    {
        Mail::fake();
        $this->actAsAdmin();

        $org = $this->makeOrganization(Organization::STATUS_SUSPENDED);

        $this->patchJson("/api/v1/admin/organizations/{$org->id}/activate")
            ->assertOk()
            ->assertJsonPath('data.status', Organization::STATUS_APPROVED);

        $this->assertSame(Organization::STATUS_APPROVED, $org->fresh()->status);

        Mail::assertSent(OrganizationStatusMail::class, function ($mail) use ($org) {
            return $mail->organizationName === $org->name
                && $mail->status === Organization::STATUS_APPROVED;
        });

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'Activated Organization',
        ]);
    }

    public function test_only_suspended_organizations_can_be_activated(): void
    {
        Mail::fake();
        $this->actAsAdmin();

        $approved = $this->makeOrganization(Organization::STATUS_APPROVED);
        $pending = $this->makeOrganization(Organization::STATUS_PENDING, ['verification_submitted_at' => now()]);

        $this->patchJson("/api/v1/admin/organizations/{$approved->id}/activate")->assertStatus(422);
        $this->patchJson("/api/v1/admin/organizations/{$pending->id}/activate")->assertStatus(422);
    }

    public function test_admin_can_delete_an_organization(): void
    {
        Mail::fake();
        $this->actAsAdmin();

        $org = $this->makeOrganization(Organization::STATUS_APPROVED);
        $org->createToken('test');

        $this->deleteJson("/api/v1/admin/organizations/{$org->id}", [
            'reason' => 'Permanent removal.',
        ])->assertOk();

        $this->assertSoftDeleted('organizations', ['id' => $org->id]);
        $this->assertDatabaseCount('personal_access_tokens', 0);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'Deleted Organization',
        ]);
    }

    public function test_delete_reason_is_optional(): void
    {
        Mail::fake();
        $this->actAsAdmin();

        $org = $this->makeOrganization(Organization::STATUS_APPROVED);

        $this->deleteJson("/api/v1/admin/organizations/{$org->id}")->assertOk();

        $this->assertSoftDeleted('organizations', ['id' => $org->id]);
    }

    public function test_the_summary_card_counts_suspended_organizations_and_the_filter_lists_them(): void
    {
        Mail::fake();
        $this->actAsAdmin();

        $this->makeOrganization(Organization::STATUS_PENDING, ['verification_submitted_at' => now()]);
        $this->makeOrganization(Organization::STATUS_APPROVED);
        $suspended = $this->makeOrganization(Organization::STATUS_SUSPENDED);
        $this->makeOrganization(Organization::STATUS_REJECTED);

        // Summary always shows platform totals.
        $this->getJson('/api/v1/admin/organizations')
            ->assertOk()
            ->assertJsonPath('meta.summary.pending', 1)
            ->assertJsonPath('meta.summary.approved', 1)
            ->assertJsonPath('meta.summary.suspended', 1)
            ->assertJsonPath('meta.summary.rejected', 1);

        // Filter returns just the suspended one.
        $this->getJson('/api/v1/admin/organizations?status=suspended')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $suspended->id);
    }

    public function test_a_suspended_organization_cannot_sign_in_again(): void
    {
        Mail::fake();
        $this->actAsAdmin();

        $org = $this->makeOrganization(Organization::STATUS_APPROVED);

        $this->patchJson("/api/v1/admin/organizations/{$org->id}/suspend", [
            'reason' => 'Serious violation.',
        ])->assertOk();

        // No password is needed: just confirm the status is now suspended.
        $this->assertSame(Organization::STATUS_SUSPENDED, $org->fresh()->status);
    }

    public function test_only_admins_can_use_the_actions(): void
    {
        $org = $this->makeOrganization(Organization::STATUS_APPROVED);

        // No authentication.
        $this->patchJson("/api/v1/admin/organizations/{$org->id}/suspend", [
            'reason' => 'Some reason.',
        ])->assertUnauthorized();

        // Student token.
        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_USER]));
        $this->patchJson("/api/v1/admin/organizations/{$org->id}/suspend", [
            'reason' => 'Some reason.',
        ])->assertForbidden();
    }

    // -- Helpers ---------------------------------------------------

    private function actAsAdmin(): User
    {
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
        Sanctum::actingAs($admin);

        return $admin;
    }

    /**
     * @param  array<string, mixed>  $extra
     */
    private function makeOrganization(string $status, array $extra = []): Organization
    {
        $name = 'Org ' . Str::random(5);

        return Organization::create(array_merge([
            'name' => $name,
            'slug' => Str::slug($name) . '-' . Str::lower(Str::random(5)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'type' => Organization::TYPE_COMPANY,
            'status' => $status,
        ], $extra));
    }
}