<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\Organization;
use App\Models\OrganizationDocument;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminOrganizationListTest extends TestCase
{
    use RefreshDatabase;

    // -- The queue -------------------------------------------------

    public function test_the_default_list_is_the_organizations_waiting_for_the_admin(): void
    {
        $this->actAsAdmin();

        $waiting = $this->makeOrganization('Waiting Org', Organization::STATUS_PENDING, ['verification_submitted_at' => now()]);
        $this->makeOrganization('Unfinished Org', Organization::STATUS_PENDING);
        $this->makeOrganization('Approved Org', Organization::STATUS_APPROVED);
        $this->makeOrganization('Rejected Org', Organization::STATUS_REJECTED);

        $response = $this->getJson('/api/v1/admin/organizations')->assertOk();

        $this->assertCount(1, $response->json('data'));
        $response->assertJsonPath('data.0.id', $waiting->id)
            ->assertJsonPath('data.0.status', 'pending')
            ->assertJsonPath('meta.total', 1);
    }

    public function test_an_organization_that_never_sent_its_request_is_never_listed(): void
    {
        $this->actAsAdmin();
        $this->makeOrganization('Unfinished Org', Organization::STATUS_PENDING);
        $this->makeOrganization('Approved Org', Organization::STATUS_APPROVED);

        foreach (['pending', 'approved', 'rejected', 'all'] as $status) {
            $names = collect($this->getJson("/api/v1/admin/organizations?status={$status}")->assertOk()->json('data'))
                ->pluck('name')->all();

            $this->assertNotContains('Unfinished Org', $names, "status={$status}");
        }

        $this->assertCount(1, $this->getJson('/api/v1/admin/organizations?status=all')->json('data'));
    }

    public function test_each_status_lists_its_own_organizations(): void
    {
        $this->actAsAdmin();
        $this->makeOrganization('Waiting', Organization::STATUS_PENDING, ['verification_submitted_at' => now()]);
        $this->makeOrganization('Approved One', Organization::STATUS_APPROVED);
        $this->makeOrganization('Approved Two', Organization::STATUS_APPROVED);
        $this->makeOrganization('Rejected One', Organization::STATUS_REJECTED);

        $this->assertCount(2, $this->getJson('/api/v1/admin/organizations?status=approved')->json('data'));
        $this->assertCount(1, $this->getJson('/api/v1/admin/organizations?status=rejected')->json('data'));
        $this->assertCount(4, $this->getJson('/api/v1/admin/organizations?status=all')->json('data'));
    }

    // -- The three cards -------------------------------------------

    public function test_the_cards_count_real_organizations_whatever_the_filter(): void
    {
        $this->actAsAdmin();

        foreach (range(1, 2) as $i) {
            $this->makeOrganization("Waiting {$i}", Organization::STATUS_PENDING, ['verification_submitted_at' => now()]);
        }
        foreach (range(1, 3) as $i) {
            $this->makeOrganization("Approved {$i}", Organization::STATUS_APPROVED);
        }
        $this->makeOrganization('Rejected', Organization::STATUS_REJECTED);
        // Registered but never sent the request: in no card.
        $this->makeOrganization('Unfinished A', Organization::STATUS_PENDING);
        $this->makeOrganization('Unfinished B', Organization::STATUS_PENDING);

        foreach (['', '?status=approved', '?status=rejected', '?status=all'] as $query) {
            $this->getJson('/api/v1/admin/organizations' . $query)
                ->assertOk()
                ->assertJsonPath('meta.summary.pending', 2)
                ->assertJsonPath('meta.summary.approved', 3)
                ->assertJsonPath('meta.summary.rejected', 1);
        }
    }

    // -- What a card shows -----------------------------------------

    public function test_a_card_has_the_real_details_of_the_request(): void
    {
        $this->actAsAdmin();

        $org = $this->makeOrganization('Tech University', Organization::STATUS_PENDING, [
            'type' => Organization::TYPE_UNIVERSITY,
            'city' => 'Amman',
            'country' => 'Jordan',
            'representative_name' => 'Dr. Tareq',
            'representative_title' => 'Dean',
            'representative_phone' => '0791234567',
            'verification_submitted_at' => now(),
            'license_document' => 'licenses/license.pdf',
        ]);
        OrganizationDocument::create([
            'organization_id' => $org->id,
            'kind' => 'verification',
            'path' => 'licenses/license.pdf',
            'original_name' => 'University_License.pdf',
            'mime_type' => 'application/pdf',
            'size' => 2457600,
        ]);

        // Previous events = published and completed ones only.
        $this->makeEvent($org, Event::STATUS_PUBLISHED);
        $this->makeEvent($org, Event::STATUS_COMPLETED);
        $this->makeEvent($org, Event::STATUS_DRAFT);
        $this->makeEvent($org, Event::STATUS_PENDING_REVIEW);

        $this->getJson('/api/v1/admin/organizations')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Tech University')
            ->assertJsonPath('data.0.type', 'University')
            ->assertJsonPath('data.0.city', 'Amman')
            ->assertJsonPath('data.0.email', $org->email)
            ->assertJsonPath('data.0.representative_name', 'Dr. Tareq')
            ->assertJsonPath('data.0.representative_title', 'Dean')
            ->assertJsonPath('data.0.has_license_document', true)
            ->assertJsonPath('data.0.documents_count', 1)
            ->assertJsonPath('data.0.documents.0.name', 'University_License.pdf')
            ->assertJsonPath('data.0.documents.0.mime_type', 'application/pdf')
            ->assertJsonPath('data.0.documents.0.size', 2457600)
            ->assertJsonStructure(['data' => [['documents' => [['uploaded_at']]]]])
            ->assertJsonPath('data.0.events_count', 2)
            ->assertJsonPath('data.0.rejection_count', 0)
            ->assertJsonMissingPath('data.0.documents.0.path');
    }

    public function test_a_rejected_organization_shows_the_reason_and_the_retry(): void
    {
        $this->actAsAdmin();
        $this->makeOrganization('Rejected Org', Organization::STATUS_REJECTED, [
            'admin_notes' => 'The document is unreadable.',
            'rejection_count' => 1,
        ]);
        $this->makeOrganization('Blocked Org', Organization::STATUS_REJECTED, [
            'admin_notes' => 'Still not valid.',
            'rejection_count' => 2,
        ]);

        $rows = collect($this->getJson('/api/v1/admin/organizations?status=rejected')->assertOk()->json('data'))
            ->keyBy('name');

        $this->assertSame('The document is unreadable.', $rows['Rejected Org']['admin_notes']);
        $this->assertSame(1, $rows['Rejected Org']['rejection_count']);
        $this->assertTrue($rows['Rejected Org']['can_reapply']);
        $this->assertFalse($rows['Blocked Org']['can_reapply']);
    }

    public function test_the_list_never_shows_secrets_or_file_paths(): void
    {
        $this->actAsAdmin();
        $this->makeOrganization('Waiting', Organization::STATUS_PENDING, [
            'verification_submitted_at' => now(),
            'license_document' => 'licenses/private.pdf',
        ]);

        $row = $this->getJson('/api/v1/admin/organizations')->json('data.0');

        $this->assertArrayNotHasKey('password', $row);
        $this->assertArrayNotHasKey('remember_token', $row);
        $this->assertArrayNotHasKey('license_document', $row);
    }

    // -- After a decision ------------------------------------------

    public function test_the_decision_answers_with_the_updated_card_and_the_counts_follow(): void
    {
        \Illuminate\Support\Facades\Mail::fake();
        $this->actAsAdmin();

        $first = $this->makeOrganization('First', Organization::STATUS_PENDING, ['verification_submitted_at' => now()]);
        $second = $this->makeOrganization('Second', Organization::STATUS_PENDING, ['verification_submitted_at' => now()]);
        OrganizationDocument::create([
            'organization_id' => $first->id, 'kind' => 'verification', 'path' => 'licenses/a.pdf',
            'original_name' => 'a.pdf', 'mime_type' => 'application/pdf', 'size' => 100,
        ]);

        $this->patchJson("/api/v1/admin/organizations/{$first->id}/approve")
            ->assertOk()
            ->assertJsonPath('data.status', 'approved')
            ->assertJsonPath('data.documents_count', 1)
            ->assertJsonPath('data.events_count', 0);

        $this->patchJson("/api/v1/admin/organizations/{$second->id}/reject", ['admin_notes' => 'The document is unreadable.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'rejected')
            ->assertJsonPath('data.admin_notes', 'The document is unreadable.')
            ->assertJsonPath('data.rejection_count', 1);

        $this->getJson('/api/v1/admin/organizations')
            ->assertOk()
            ->assertJsonPath('meta.summary.pending', 0)
            ->assertJsonPath('meta.summary.approved', 1)
            ->assertJsonPath('meta.summary.rejected', 1);
    }

    public function test_the_detail_view_has_the_documents_and_the_events_count(): void
    {
        $this->actAsAdmin();
        $org = $this->makeOrganization('Detail Org', Organization::STATUS_APPROVED);
        OrganizationDocument::create([
            'organization_id' => $org->id, 'kind' => 'verification', 'path' => 'licenses/a.pdf',
            'original_name' => 'a.pdf', 'mime_type' => 'application/pdf', 'size' => 100,
        ]);
        $this->makeEvent($org, Event::STATUS_PUBLISHED);

        $this->getJson("/api/v1/admin/organizations/{$org->id}")
            ->assertOk()
            ->assertJsonPath('data.documents_count', 1)
            ->assertJsonPath('data.documents.0.name', 'a.pdf')
            ->assertJsonPath('data.events_count', 1);
    }

    // -- Who can call ----------------------------------------------

    public function test_only_admins_can_use_the_list(): void
    {
        $this->getJson('/api/v1/admin/organizations')->assertStatus(401);

        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_USER]));
        $this->getJson('/api/v1/admin/organizations')->assertStatus(403);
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
    private function makeOrganization(string $name, string $status, array $extra = []): Organization
    {
        return Organization::create(array_merge([
            'name' => $name,
            'slug' => Str::slug($name) . '-' . Str::lower(Str::random(5)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'type' => Organization::TYPE_COMPANY,
            'status' => $status,
        ], $extra));
    }

    private function makeEvent(Organization $org, string $status): Event
    {
        $title = 'Event ' . Str::random(6);

        return Event::create([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test event.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => $status,
        ]);
    }
}