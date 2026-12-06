<?php

namespace Tests\Feature;

use App\Models\AdminReport;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\User;
use App\Services\AdminReportService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminReportsTest extends TestCase
{
    use RefreshDatabase;

    // -- Users report ----------------------------------------------

    public function test_the_users_report_counts_the_platform_now_and_the_new_accounts_of_the_period(): void
    {
        // Sunday 20 December 2026: "this month" is 20 days, so the chart is weekly.
        $this->travelTo(Carbon::parse('2026-12-20 10:00:00', 'Asia/Amman'));

        $this->makeStudent(User::STATUS_ACTIVE);
        $this->makeStudent(User::STATUS_ACTIVE);
        $this->makeStudent(User::STATUS_SUSPENDED);
        $this->makeStudent(User::STATUS_BANNED);
        $this->makeOrganization(Organization::STATUS_APPROVED);
        $this->makeOrganization(Organization::STATUS_SUSPENDED);
        $this->makeOrganization(Organization::STATUS_PENDING, 'Org Waiting', ['verification_submitted_at' => now()]);

        // An old account: it is in the totals but is not new in this period.
        $old = $this->makeStudent(User::STATUS_ACTIVE);
        $old->forceFill(['created_at' => now()->subDays(60)])->save();

        $this->actAsAdmin();

        $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'users']))
            ->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.type', 'users')
            ->assertJsonPath('data.snapshot.totals.students_count', 5)
            ->assertJsonPath('data.snapshot.totals.organizations_count', 3)
            ->assertJsonPath('data.snapshot.totals.total_users', 8)
            ->assertJsonPath('data.snapshot.totals.new_users', 7)
            ->assertJsonPath('data.snapshot.totals.active_users', 4)
            ->assertJsonPath('data.snapshot.totals.suspended_users', 2)
            ->assertJsonPath('data.snapshot.totals.banned_users', 1)
            ->assertJsonPath('data.snapshot.granularity', 'week')
            ->assertJsonCount(3, 'data.snapshot.series')
            ->assertJsonPath('data.snapshot.series.0.label', '1W')
            ->assertJsonPath('data.snapshot.series.0.total', 0)
            ->assertJsonPath('data.snapshot.series.2.label', '3W')
            ->assertJsonPath('data.snapshot.series.2.students', 4)
            ->assertJsonPath('data.snapshot.series.2.organizations', 3)
            ->assertJsonPath('data.snapshot.series.2.total', 7)
            ->assertJsonPath('data.snapshot.table.total', 7)
            ->assertJsonCount(7, 'data.snapshot.table.rows')
            ->assertJsonPath('data.snapshot.table.truncated', false);
    }

    public function test_the_users_table_lists_the_newest_first_with_role_and_status(): void
    {
        $older = $this->makeStudent(User::STATUS_ACTIVE, 'Older Student');
        $older->forceFill(['created_at' => now()->subMinutes(10)])->save();
        $newer = $this->makeOrganization(Organization::STATUS_APPROVED, 'Newer Org');
        $newer->forceFill(['created_at' => now()->subMinutes(5)])->save();

        $this->actAsAdmin();

        $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'users']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.table.rows.0.name', 'Newer Org')
            ->assertJsonPath('data.snapshot.table.rows.0.role', 'organization')
            ->assertJsonPath('data.snapshot.table.rows.0.status', 'approved')
            ->assertJsonPath('data.snapshot.table.rows.1.name', 'Older Student')
            ->assertJsonPath('data.snapshot.table.rows.1.role', 'student')
            ->assertJsonPath('data.snapshot.table.rows.1.status', 'active');
    }

    public function test_admin_accounts_are_not_counted_as_users(): void
    {
        $this->actAsAdmin();

        $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'users']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.totals.total_users', 0)
            ->assertJsonPath('data.snapshot.totals.new_users', 0);
    }

    public function test_the_chart_buckets_follow_the_length_of_the_period(): void
    {
        $this->travelTo(Carbon::parse('2026-12-20 10:00:00', 'Asia/Amman'));
        $this->actAsAdmin();

        $cases = [
            // [period, granularity, number of bars, first label]
            [['period_type' => 'today'], 'day', 1, '2026-12-20'],
            [['period_type' => 'this_week'], 'day', 1, '2026-12-20'],
            [['period_type' => 'this_month'], 'week', 3, '1W'],
            [['period_type' => 'last_3_months'], 'month', 4, '2026-09'],
            [['period_type' => 'this_year'], 'month', 12, '2026-01'],
            [['period_type' => 'custom', 'start_date' => '2026-12-01', 'end_date' => '2026-12-07'], 'day', 7, '2026-12-01'],
            [['period_type' => 'custom', 'start_date' => '2026-12-01', 'end_date' => '2026-12-08'], 'week', 2, '1W'],
        ];

        foreach ($cases as [$period, $granularity, $bars, $firstLabel]) {
            $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'users'] + $period))
                ->assertStatus(201)
                ->assertJsonPath('data.snapshot.granularity', $granularity)
                ->assertJsonCount($bars, 'data.snapshot.series')
                ->assertJsonPath('data.snapshot.series.0.label', $firstLabel);
        }
    }

    public function test_periods_become_fixed_dates_in_amman_time(): void
    {
        // Wednesday 9 December 2026: the week started on Sunday the 6th.
        $this->travelTo(Carbon::parse('2026-12-09 10:00:00', 'Asia/Amman'));
        $this->actAsAdmin();

        $expected = [
            'today' => ['2026-12-09', '2026-12-09'],
            'this_week' => ['2026-12-06', '2026-12-09'],
            'this_month' => ['2026-12-01', '2026-12-09'],
            'last_3_months' => ['2026-09-09', '2026-12-09'],
            'this_year' => ['2026-01-01', '2026-12-09'],
        ];

        foreach ($expected as $periodType => [$start, $end]) {
            $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'users', 'period_type' => $periodType]))
                ->assertStatus(201)
                ->assertJsonPath('data.period.type', $periodType)
                ->assertJsonPath('data.period.start_date', $start)
                ->assertJsonPath('data.period.end_date', $end);
        }
    }

    // -- Events report ---------------------------------------------

    public function test_the_events_report_has_totals_a_pie_by_type_and_applicants_per_event(): void
    {
        $org = $this->makeOrganization(Organization::STATUS_APPROVED);
        $a = $this->makeEvent($org, ['title' => 'Event A', 'type' => Event::TYPE_WORKSHOP]);
        $b = $this->makeEvent($org, ['title' => 'Event B', 'type' => Event::TYPE_COMPETITION]);
        $this->makeEvent($org, ['title' => 'Event D', 'type' => Event::TYPE_EVENT, 'status' => Event::STATUS_DRAFT]);
        $this->makeEvent($org, ['title' => 'Event E', 'type' => Event::TYPE_COURSE, 'status' => Event::STATUS_COMPLETED]);

        $this->makeRegistration($a, EventRegistration::STATUS_CONFIRMED);
        $this->makeRegistration($a, EventRegistration::STATUS_CONFIRMED);
        $this->makeRegistration($a, EventRegistration::STATUS_PENDING);
        $this->makeRegistration($a, EventRegistration::STATUS_CANCELLED);
        $this->makeRegistration($b, EventRegistration::STATUS_REJECTED);

        $this->actAsAdmin();

        $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'events']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.totals.total_events', 4)
            ->assertJsonPath('data.snapshot.totals.active_events', 2)
            ->assertJsonPath('data.snapshot.totals.registrations', 4)
            ->assertJsonPath('data.snapshot.totals.acceptance_rate', 50)
            ->assertJsonCount(4, 'data.snapshot.by_type')
            ->assertJsonPath('data.snapshot.by_type.0.type', 'event')
            ->assertJsonPath('data.snapshot.by_type.0.count', 1)
            ->assertJsonPath('data.snapshot.by_type.0.percent', 25)
            ->assertJsonPath('data.snapshot.by_type.2.type', 'competition')
            ->assertJsonPath('data.snapshot.table.total', 4)
            ->assertJsonPath('data.snapshot.table.rows.0.event.title', 'Event A')
            ->assertJsonPath('data.snapshot.table.rows.0.organization', 'Org One')
            ->assertJsonPath('data.snapshot.table.rows.0.applicants', 3)
            ->assertJsonPath('data.snapshot.table.rows.0.accepted', 2)
            ->assertJsonPath('data.snapshot.table.rows.1.event.title', 'Event B')
            ->assertJsonPath('data.snapshot.table.rows.1.applicants', 1)
            ->assertJsonPath('data.snapshot.table.rows.2.event.title', 'Event D')
            ->assertJsonPath('data.snapshot.table.rows.2.applicants', 0);
    }

    // -- Registrations report --------------------------------------

    public function test_the_registrations_report_uses_the_real_status_of_each_request(): void
    {
        $org = $this->makeOrganization(Organization::STATUS_APPROVED);
        // This event has already started, yet its pending request stays pending here.
        $started = $this->makeEvent($org, ['title' => 'Started', 'start_date' => now()->subDay(), 'end_date' => now()->addDay()]);
        $upcoming = $this->makeEvent($org, ['title' => 'Upcoming']);

        $this->makeRegistration($started, EventRegistration::STATUS_CONFIRMED, now()->subMinutes(3));
        $this->makeRegistration($started, EventRegistration::STATUS_PENDING, now()->subMinutes(2));
        $this->makeRegistration($upcoming, EventRegistration::STATUS_REJECTED, now()->subMinute());
        $this->makeRegistration($upcoming, EventRegistration::STATUS_CANCELLED, now()->subMinute());

        $this->actAsAdmin();

        $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'registrations']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.totals.total', 3)
            ->assertJsonPath('data.snapshot.totals.accepted', 1)
            ->assertJsonPath('data.snapshot.totals.pending', 1)
            ->assertJsonPath('data.snapshot.totals.rejected', 1)
            ->assertJsonPath('data.snapshot.table.total', 3)
            ->assertJsonPath('data.snapshot.table.rows.0.event.title', 'Upcoming')
            ->assertJsonPath('data.snapshot.table.rows.0.organization', 'Org One')
            ->assertJsonPath('data.snapshot.table.rows.0.status', 'rejected')
            ->assertJsonPath('data.snapshot.table.rows.1.status', 'pending')
            ->assertJsonPath('data.snapshot.table.rows.2.status', 'confirmed');
    }

    public function test_registrations_are_filtered_by_the_date_they_were_made(): void
    {
        $org = $this->makeOrganization(Organization::STATUS_APPROVED);
        $event = $this->makeEvent($org);

        $this->makeRegistration($event, EventRegistration::STATUS_CONFIRMED, now());
        $this->makeRegistration($event, EventRegistration::STATUS_CONFIRMED, now()->subDays(60));

        $this->actAsAdmin();

        $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'registrations', 'period_type' => 'this_month']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.totals.total', 1);
    }

    public function test_a_table_is_cut_at_the_row_limit_with_the_full_count(): void
    {
        $org = $this->makeOrganization(Organization::STATUS_APPROVED);
        $event = $this->makeEvent($org);

        foreach (range(1, 3) as $i) {
            $this->makeRegistration($event, EventRegistration::STATUS_PENDING, now()->subMinutes($i));
        }

        $this->app->instance(AdminReportService::class, app(AdminReportService::class)->withRowLimit(2));
        $this->actAsAdmin();

        $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'registrations']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.totals.total', 3)
            ->assertJsonPath('data.snapshot.table.total', 3)
            ->assertJsonCount(2, 'data.snapshot.table.rows')
            ->assertJsonPath('data.snapshot.table.truncated', true);
    }

    // -- Organizations report --------------------------------------

    public function test_the_organizations_report_counts_verified_waiting_and_published(): void
    {
        $a = $this->makeOrganization(Organization::STATUS_APPROVED, 'Org A');
        $b = $this->makeOrganization(Organization::STATUS_APPROVED, 'Org B');
        $this->makeOrganization(Organization::STATUS_PENDING, 'Org C', ['verification_submitted_at' => now()]);
        // Org D registered but never sent its request: it is not counted anywhere.
        $this->makeOrganization(Organization::STATUS_PENDING, 'Org D');
        $this->makeOrganization(Organization::STATUS_SUSPENDED, 'Org E');
        $this->makeOrganization(Organization::STATUS_REJECTED, 'Org F');

        $this->makeEvent($a);
        $this->makeEvent($a);
        $this->makeEvent($a, ['status' => Event::STATUS_DRAFT]);
        $this->makeEvent($b, ['status' => Event::STATUS_COMPLETED]);

        $this->actAsAdmin();

        $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'organizations']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.totals.total_organizations', 5)
            ->assertJsonPath('data.snapshot.totals.verified', 2)
            ->assertJsonPath('data.snapshot.totals.awaiting_verification', 1)
            ->assertJsonPath('data.snapshot.totals.published_opportunities', 3)
            ->assertJsonPath('data.snapshot.totals.new_organizations', 5)
            ->assertJsonCount(2, 'data.snapshot.top_organizations')
            ->assertJsonPath('data.snapshot.top_organizations.0.name', 'Org A')
            ->assertJsonPath('data.snapshot.top_organizations.0.published_events', 2)
            ->assertJsonPath('data.snapshot.table.total', 5)
            ->assertJsonPath('data.snapshot.table.rows.0.name', 'Org A')
            ->assertJsonPath('data.snapshot.table.rows.0.type', 'Company')
            ->assertJsonPath('data.snapshot.table.rows.0.verified', true)
            ->assertJsonPath('data.snapshot.table.rows.0.published_events', 2)
            ->assertJsonPath('data.snapshot.table.rows.1.name', 'Org B')
            ->assertJsonPath('data.snapshot.table.rows.2.name', 'Org C')
            ->assertJsonPath('data.snapshot.table.rows.2.verified', false);
    }

    public function test_a_registration_that_never_sent_its_request_is_not_counted_anywhere(): void
    {
        $this->makeOrganization(Organization::STATUS_PENDING, 'Unfinished');
        $this->makeOrganization(Organization::STATUS_PENDING, 'Waiting', ['verification_submitted_at' => now()]);
        $this->actAsAdmin();

        $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'users']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.totals.organizations_count', 1)
            ->assertJsonPath('data.snapshot.totals.total_users', 1)
            ->assertJsonPath('data.snapshot.totals.new_users', 1)
            ->assertJsonPath('data.snapshot.table.total', 1)
            ->assertJsonPath('data.snapshot.table.rows.0.name', 'Waiting')
            ->assertJsonPath('data.snapshot.table.rows.0.status', 'pending');

        $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'organizations']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.totals.total_organizations', 1)
            ->assertJsonPath('data.snapshot.totals.awaiting_verification', 1)
            ->assertJsonPath('data.snapshot.totals.new_organizations', 1)
            ->assertJsonPath('data.snapshot.table.total', 1)
            ->assertJsonPath('data.snapshot.table.rows.0.name', 'Waiting');
    }

    // -- Saved report never changes --------------------------------

    public function test_a_saved_report_keeps_its_numbers(): void
    {
        $this->actAsAdmin();

        $id = $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'users']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.totals.students_count', 0)
            ->json('data.id');

        $this->makeStudent(User::STATUS_ACTIVE);

        $this->getJson("/api/v1/admin/reports/{$id}")
            ->assertOk()
            ->assertJsonPath('data.snapshot.totals.students_count', 0);
    }

    // -- Validation ------------------------------------------------

    public function test_the_report_name_is_required(): void
    {
        $this->actAsAdmin();

        $this->postJson('/api/v1/admin/reports', $this->payload(['name' => '']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['name']);
    }

    public function test_type_period_and_format_must_be_known_values(): void
    {
        $this->actAsAdmin();

        // The platform performance report is not available yet.
        $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'platform_performance', 'period_type' => 'forever', 'format' => 'word']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['type', 'period_type', 'format']);
    }

    public function test_a_custom_period_needs_valid_dates(): void
    {
        $this->actAsAdmin();

        $custom = ['type' => 'users', 'period_type' => 'custom'];

        $this->postJson('/api/v1/admin/reports', $this->payload($custom))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['start_date', 'end_date']);

        $this->postJson('/api/v1/admin/reports', $this->payload($custom + ['start_date' => '2026-11-10', 'end_date' => '2026-11-01']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['end_date']);

        $this->postJson('/api/v1/admin/reports', $this->payload($custom + ['start_date' => '2026-11-10', 'end_date' => '2026-11-10']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['end_date']);

        $this->assertSame(0, AdminReport::count());
    }

    public function test_the_options_list_the_allowed_values(): void
    {
        $this->actAsAdmin();

        $this->getJson('/api/v1/admin/reports/options')
            ->assertOk()
            ->assertJsonPath('data.types', ['users', 'events', 'registrations', 'organizations'])
            ->assertJsonPath('data.formats', ['pdf', 'excel'])
            ->assertJsonCount(6, 'data.period_types');
    }

    // -- List ------------------------------------------------------

    public function test_the_list_pages_by_six_and_carries_the_summary_cards(): void
    {
        $admin = $this->actAsAdmin();

        foreach (range(1, 8) as $i) {
            $this->makeReport($admin, "Report {$i}", 'users');
        }
        // Old reports are in the total but not in this month.
        AdminReport::query()->limit(2)->get()->each(
            fn (AdminReport $report) => $report->forceFill(['created_at' => now()->subDays(60)])->save()
        );

        $first = $this->getJson('/api/v1/admin/reports')->assertOk();
        $this->assertCount(6, $first->json('data'));
        $first->assertJsonPath('meta.per_page', 6)
            ->assertJsonPath('meta.total', 8)
            ->assertJsonPath('meta.summary.total_reports', 8)
            ->assertJsonPath('meta.summary.reports_this_month', 6)
            ->assertJsonPath('meta.summary.reports_this_month_percent', 75)
            ->assertJsonPath('data.0.created_by.name', $admin->name)
            ->assertJsonMissingPath('data.0.snapshot');

        $this->assertCount(2, $this->getJson('/api/v1/admin/reports?page=2')->assertOk()->json('data'));
    }

    public function test_the_list_can_be_searched_filtered_and_sorted(): void
    {
        $admin = $this->actAsAdmin();

        $this->makeReport($admin, 'Monthly users', 'users');
        $this->makeReport($admin, 'Annual events', 'events');
        $this->makeReport($admin, 'Zeta users', 'users');

        $this->assertCount(1, $this->getJson('/api/v1/admin/reports?search=Annual')->json('data'));
        $this->assertCount(2, $this->getJson('/api/v1/admin/reports?type=users')->json('data'));

        $this->getJson('/api/v1/admin/reports?sort=name')
            ->assertJsonPath('data.0.name', 'Annual events')
            ->assertJsonPath('data.2.name', 'Zeta users');

        $this->getJson('/api/v1/admin/reports?sort=name&direction=desc')
            ->assertJsonPath('data.0.name', 'Zeta users');

        $this->getJson('/api/v1/admin/reports?sort=type')
            ->assertJsonPath('data.0.type', 'events');

        $this->getJson('/api/v1/admin/reports?sort=date&direction=asc')
            ->assertJsonPath('data.0.name', 'Monthly users');

        $this->getJson('/api/v1/admin/reports')
            ->assertJsonPath('data.0.name', 'Zeta users');
    }

    // -- Preview, rename, delete -----------------------------------

    public function test_a_report_can_be_previewed_renamed_and_deleted(): void
    {
        $this->actAsAdmin();

        $id = $this->postJson('/api/v1/admin/reports', $this->payload(['name' => 'First name', 'type' => 'organizations']))
            ->assertStatus(201)
            ->json('data.id');

        $this->getJson("/api/v1/admin/reports/{$id}")
            ->assertOk()
            ->assertJsonPath('data.name', 'First name')
            ->assertJsonPath('data.format', 'pdf')
            ->assertJsonStructure(['data' => ['snapshot' => ['totals', 'top_organizations', 'table']]]);

        $this->patchJson("/api/v1/admin/reports/{$id}", ['name' => 'Better name'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Better name');
        $this->assertSame('Better name', AdminReport::find($id)->name);

        $this->patchJson("/api/v1/admin/reports/{$id}", ['name' => ''])->assertStatus(422);

        $this->deleteJson("/api/v1/admin/reports/{$id}")->assertOk();
        $this->assertNull(AdminReport::find($id));
        $this->getJson("/api/v1/admin/reports/{$id}")->assertStatus(404);
    }

    public function test_reports_are_shared_between_admins(): void
    {
        $first = $this->makeAdmin('First Admin');
        $report = $this->makeReport($first, 'Shared report', 'users');

        Sanctum::actingAs($this->makeAdmin('Second Admin'));

        $this->getJson("/api/v1/admin/reports/{$report->id}")->assertOk()
            ->assertJsonPath('data.created_by.name', 'First Admin');
        $this->patchJson("/api/v1/admin/reports/{$report->id}", ['name' => 'Renamed'])->assertOk();
        $this->deleteJson("/api/v1/admin/reports/{$report->id}")->assertOk();
    }

    public function test_the_creator_name_is_kept(): void
    {
        $admin = $this->makeAdmin('Creator Admin');
        Sanctum::actingAs($admin);

        $this->postJson('/api/v1/admin/reports', $this->payload(['type' => 'users']))
            ->assertStatus(201)
            ->assertJsonPath('data.created_by.id', $admin->id)
            ->assertJsonPath('data.created_by.name', 'Creator Admin');
    }

    // -- Who can call ----------------------------------------------

    public function test_only_admins_can_use_the_admin_reports(): void
    {
        $this->getJson('/api/v1/admin/reports')->assertStatus(401);

        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_USER]));

        $this->assertContains($this->getJson('/api/v1/admin/reports')->getStatusCode(), [401, 403]);
        $this->assertContains($this->postJson('/api/v1/admin/reports', $this->payload())->getStatusCode(), [401, 403]);
        $this->assertSame(0, AdminReport::count());
    }

    // -- Helpers ---------------------------------------------------

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function payload(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Test report',
            'type' => 'users',
            'period_type' => 'this_month',
            'format' => 'pdf',
        ], $overrides);
    }

    private function makeAdmin(string $name = 'Admin User'): User
    {
        return User::factory()->create(['role' => User::ROLE_ADMIN, 'name' => $name]);
    }

    private function actAsAdmin(): User
    {
        $admin = $this->makeAdmin();
        Sanctum::actingAs($admin);

        return $admin;
    }

    private function makeStudent(string $status, string $name = 'Student'): User
    {
        return User::factory()->create(['role' => User::ROLE_USER, 'status' => $status, 'name' => $name]);
    }

    /**
     * @param  array<string, mixed>  $extra
     */
    private function makeOrganization(string $status, string $name = 'Org One', array $extra = []): Organization
    {
        return Organization::create(array_merge([
            'name' => $name,
            'slug' => Str::slug($name) . '-' . Str::lower(Str::random(6)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'type' => Organization::TYPE_COMPANY,
            'status' => $status,
        ], $extra));
    }

    /**
     * A published event unless the overrides say otherwise.
     *
     * @param  array<string, mixed>  $overrides
     */
    private function makeEvent(Organization $org, array $overrides = []): Event
    {
        $title = $overrides['title'] ?? 'Event ' . Str::random(6);

        return Event::create(array_merge([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test event.',
            'type' => Event::TYPE_WORKSHOP,
            'status' => Event::STATUS_PUBLISHED,
        ], $overrides));
    }

    private function makeRegistration(Event $event, string $status, ?\DateTimeInterface $registeredAt = null): EventRegistration
    {
        return EventRegistration::create(array_filter([
            'event_id' => $event->id,
            'user_id' => User::factory()->create(['role' => User::ROLE_USER])->id,
            'status' => $status,
            'registered_at' => $registeredAt,
        ]));
    }

    private function makeReport(User $admin, string $name, string $type): AdminReport
    {
        return AdminReport::create([
            'created_by' => $admin->id,
            'created_by_name' => $admin->name,
            'name' => $name,
            'type' => $type,
            'period_type' => 'this_month',
            'start_date' => now('Asia/Amman')->startOfMonth()->toDateString(),
            'end_date' => now('Asia/Amman')->toDateString(),
            'format' => 'pdf',
            'data' => [],
            'generated_at' => now(),
        ]);
    }
}