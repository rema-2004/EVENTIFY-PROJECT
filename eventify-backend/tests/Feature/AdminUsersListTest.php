<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminUsersListTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_list_has_students_and_organizations_with_a_role_each(): void
    {
        $this->actAsAdmin();
        $this->makeStudent(['name' => 'Student One', 'email' => 'student1@example.com']);
        $this->makeOrganization(['name' => 'Org One', 'email' => 'org1@example.com']);

        $response = $this->getJson('/api/v1/admin/users')->assertOk();

        $this->assertCount(2, $response->json('data'));
        $response->assertJsonPath('meta.total', 2)
            ->assertJsonStructure(['data' => [['id', 'name', 'email', 'role', 'status', 'joined_at']]]);

        $roles = collect($response->json('data'))->pluck('role')->sort()->values()->all();
        $this->assertSame(['organization', 'student'], $roles);
    }

    public function test_admin_accounts_are_not_listed(): void
    {
        $this->actAsAdmin();
        $this->makeAdmin();

        $this->getJson('/api/v1/admin/users')
            ->assertOk()
            ->assertJsonPath('meta.total', 0);
    }

    public function test_the_list_is_newest_first_across_both_kinds(): void
    {
        $this->actAsAdmin();

        $oldStudent = $this->makeStudent(['name' => 'Old Student']);
        $newOrg = $this->makeOrganization(['name' => 'New Org']);
        $midStudent = $this->makeStudent(['name' => 'Mid Student']);

        $oldStudent->forceFill(['created_at' => now()->subDays(3)])->save();
        $midStudent->forceFill(['created_at' => now()->subDay()])->save();
        $newOrg->forceFill(['created_at' => now()->subMinute()])->save();

        $names = collect($this->getJson('/api/v1/admin/users')->json('data'))->pluck('name')->all();

        $this->assertSame(['New Org', 'Mid Student', 'Old Student'], $names);
    }

    public function test_the_role_filter_shows_one_kind_only(): void
    {
        $this->actAsAdmin();
        $this->makeStudent();
        $this->makeStudent();
        $this->makeOrganization();

        $students = $this->getJson('/api/v1/admin/users?role=student')->assertOk();
        $this->assertCount(2, $students->json('data'));
        $this->assertSame(['student'], collect($students->json('data'))->pluck('role')->unique()->values()->all());

        $orgs = $this->getJson('/api/v1/admin/users?role=organization')->assertOk();
        $this->assertCount(1, $orgs->json('data'));
        $this->assertSame('organization', $orgs->json('data.0.role'));

        // Anything else means the default "all" tab: every student +
        // approved organizations only (the org above is approved).
        $this->assertCount(3, $this->getJson('/api/v1/admin/users?role=all')->json('data'));
        $this->assertCount(3, $this->getJson('/api/v1/admin/users?role=whatever')->json('data'));
    }

    public function test_the_status_filter_works_for_both_kinds(): void
    {
        $this->actAsAdmin();
        $this->makeStudent(['status' => User::STATUS_SUSPENDED]);
        $this->makeStudent(['status' => User::STATUS_ACTIVE]);
        $this->makeOrganization(['status' => Organization::STATUS_PENDING, 'verification_submitted_at' => now()]);
        $this->makeOrganization(['status' => Organization::STATUS_APPROVED]);
        $this->makeOrganization(['status' => Organization::STATUS_SUSPENDED]);

        // The default tab lists approved organizations only, so a suspended
        // organization does not appear here - only the suspended student.
        $this->assertCount(1, $this->getJson('/api/v1/admin/users?status=suspended')->json('data'));

        // A pending organization is not part of the default tab either;
        // it belongs to the organizations tab.
        $pending = $this->getJson('/api/v1/admin/users?status=pending')->assertOk();
        $this->assertCount(0, $pending->json('data'));

        // The organizations tab still sees every organization status.
        $pendingOrgs = $this->getJson('/api/v1/admin/users?role=organization&status=pending')->assertOk();
        $this->assertCount(1, $pendingOrgs->json('data'));
        $this->assertSame('organization', $pendingOrgs->json('data.0.role'));

        // An unknown status is ignored: back to the default tab
        // (2 students + 1 approved organization).
        $this->assertCount(3, $this->getJson('/api/v1/admin/users?status=nonsense')->json('data'));
    }

    public function test_search_looks_in_names_and_emails_of_both_kinds(): void
    {
        $this->actAsAdmin();
        $this->makeStudent(['name' => 'Sara Khalil', 'email' => 'sara@example.com']);
        $this->makeStudent(['name' => 'Omar Nasser', 'email' => 'omar@example.com']);
        $this->makeOrganization(['name' => 'Sara Labs', 'email' => 'hello@saralabs.test']);
        $this->makeOrganization(['name' => 'Other Org', 'email' => 'contact@other.test']);

        $this->assertCount(2, $this->getJson('/api/v1/admin/users?search=sara')->json('data'));
        $this->assertCount(1, $this->getJson('/api/v1/admin/users?search=contact@other')->json('data'));
        $this->assertCount(0, $this->getJson('/api/v1/admin/users?search=nobody')->json('data'));

        $mixed = $this->getJson('/api/v1/admin/users?search=sara&role=organization')->assertOk();
        $this->assertCount(1, $mixed->json('data'));
        $this->assertSame('Sara Labs', $mixed->json('data.0.name'));
    }

    public function test_the_list_pages_by_fifteen_over_both_kinds(): void
    {
        $this->actAsAdmin();

        foreach (range(1, 12) as $i) {
            $this->makeStudent();
        }
        foreach (range(1, 8) as $i) {
            $this->makeOrganization();
        }

        $first = $this->getJson('/api/v1/admin/users')->assertOk();
        $this->assertCount(15, $first->json('data'));
        $first->assertJsonPath('meta.total', 20)
            ->assertJsonPath('meta.per_page', 15)
            ->assertJsonPath('meta.last_page', 2);

        $this->assertCount(5, $this->getJson('/api/v1/admin/users?page=2')->json('data'));
    }

    public function test_an_organization_that_never_sent_its_request_is_not_listed(): void
    {
        $this->actAsAdmin();
        $this->makeOrganization(['name' => 'Unfinished Org', 'status' => Organization::STATUS_PENDING]);
        $this->makeOrganization(['name' => 'Waiting Org', 'status' => Organization::STATUS_PENDING, 'verification_submitted_at' => now()]);
        $this->makeOrganization(['name' => 'Approved Org', 'status' => Organization::STATUS_APPROVED]);

        // The default tab lists approved organizations only, so the pending
        // one is not there (it lives on the organizations page), and the
        // unfinished one was never listed in the first place.
        $names = collect($this->getJson('/api/v1/admin/users')->assertOk()->json('data'))->pluck('name')->sort()->values()->all();
        $this->assertSame(['Approved Org'], $names);

        $this->assertCount(0, $this->getJson('/api/v1/admin/users?search=Unfinished')->json('data'));

        // Pending organizations can still be found through their own tab.
        $this->assertCount(1, $this->getJson('/api/v1/admin/users?role=organization&status=pending')->json('data'));
    }

    public function test_deleted_accounts_are_not_listed(): void
    {
        $this->actAsAdmin();
        $student = $this->makeStudent();
        $this->makeStudent();

        $student->delete();

        $this->getJson('/api/v1/admin/users')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);
    }

    public function test_the_list_never_shows_secrets(): void
    {
        $this->actAsAdmin();
        $this->makeStudent();
        $this->makeOrganization();

        $row = $this->getJson('/api/v1/admin/users')->json('data.0');

        $this->assertArrayNotHasKey('password', $row);
        $this->assertArrayNotHasKey('remember_token', $row);
        $this->assertSame(['id', 'name', 'email', 'role', 'status', 'joined_at'], array_keys($row));
    }

    // -- Helpers ---------------------------------------------------

    private function makeAdmin(): User
    {
        return User::factory()->create(['role' => User::ROLE_ADMIN]);
    }

    private function actAsAdmin(): User
    {
        $admin = $this->makeAdmin();
        Sanctum::actingAs($admin);

        return $admin;
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function makeStudent(array $overrides = []): User
    {
        return User::factory()->create(array_merge(['role' => User::ROLE_USER], $overrides));
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function makeOrganization(array $overrides = []): Organization
    {
        $name = $overrides['name'] ?? 'Org ' . Str::random(5);

        return Organization::create(array_merge([
            'name' => $name,
            'slug' => Str::slug($name) . '-' . Str::lower(Str::random(5)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'type' => Organization::TYPE_COMPANY,
            'status' => Organization::STATUS_APPROVED,
        ], $overrides));
    }
}