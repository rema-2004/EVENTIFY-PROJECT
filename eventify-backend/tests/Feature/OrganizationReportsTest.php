<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventShare;
use App\Models\EventView;
use App\Models\Organization;
use App\Models\Report;
use App\Models\SavedOpportunity;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrganizationReportsTest extends TestCase
{
    use RefreshDatabase;

    // -- Event performance -----------------------------------------

    public function test_event_performance_compares_the_event_with_the_average(): void
    {
        $org = $this->makeOrganization();
        $a = $this->makeEvent($org, ['title' => 'Event A']);
        $b = $this->makeEvent($org, ['title' => 'Event B']);

        foreach (range(1, 3) as $i) {
            $this->makeView($a);
        }
        $this->makeView($b);
        EventShare::create(['event_id' => $a->id, 'user_id' => null]);
        SavedOpportunity::create(['event_id' => $a->id, 'user_id' => User::factory()->create()->id]);

        $this->makeRegistration($a, EventRegistration::STATUS_CONFIRMED);
        $this->makeRegistration($a, EventRegistration::STATUS_PENDING);
        $this->makeRegistration($a, EventRegistration::STATUS_REJECTED);
        $this->makeRegistration($b, EventRegistration::STATUS_CONFIRMED);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'event_performance', 'event' => $a->slug]))
            ->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.type', 'event_performance')
            ->assertJsonPath('data.event.slug', $a->slug)
            ->assertJsonPath('data.snapshot.organization.name', 'Test Organization')
            ->assertJsonPath('data.snapshot.events.0.event.title', 'Event A')
            ->assertJsonPath('data.snapshot.events.0.selected', true)
            ->assertJsonPath('data.snapshot.events.0.conversion_rate', 100)
            ->assertJsonPath('data.snapshot.events.1.event.title', 'Event B')
            ->assertJsonPath('data.snapshot.events.1.selected', false)
            ->assertJsonPath('data.snapshot.metrics.views', 3)
            ->assertJsonPath('data.snapshot.metrics.saves', 1)
            ->assertJsonPath('data.snapshot.metrics.shares', 1)
            ->assertJsonPath('data.snapshot.metrics.applicants', 3)
            ->assertJsonPath('data.snapshot.metrics.accepted', 1)
            ->assertJsonPath('data.snapshot.metrics.pending', 1)
            ->assertJsonPath('data.snapshot.metrics.rejected', 1)
            ->assertJsonPath('data.snapshot.metrics.conversion_rate', 100)
            ->assertJsonPath('data.snapshot.metrics.acceptance_rate', 33.3)
            ->assertJsonPath('data.snapshot.comparison.views.value', 3)
            ->assertJsonPath('data.snapshot.comparison.views.average', 2)
            ->assertJsonPath('data.snapshot.comparison.views.difference_percent', 50)
            ->assertJsonPath('data.snapshot.comparison.views.rank', 1)
            ->assertJsonPath('data.snapshot.comparison.views.out_of', 2)
            ->assertJsonPath('data.snapshot.comparison.shares.average', 0.5)
            ->assertJsonPath('data.snapshot.comparison.shares.difference_percent', 100)
            ->assertJsonPath('data.snapshot.comparison.acceptance_rate.difference_percent', -50)
            ->assertJsonPath('data.snapshot.comparison.acceptance_rate.rank', 2);
    }

    public function test_an_event_with_no_activity_gives_zeros_without_errors(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'event_performance', 'event' => $event->slug]))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.metrics.conversion_rate', 0)
            ->assertJsonPath('data.snapshot.metrics.acceptance_rate', 0)
            ->assertJsonPath('data.snapshot.comparison.views.average', 0)
            ->assertJsonPath('data.snapshot.comparison.views.difference_percent', 0)
            ->assertJsonPath('data.snapshot.comparison.views.rank', 1)
            ->assertJsonPath('data.snapshot.comparison.views.out_of', 1);
    }

    // -- Registrations ---------------------------------------------

    public function test_a_pending_registration_of_a_started_event_counts_as_rejected(): void
    {
        $org = $this->makeOrganization();
        $started = $this->makeEvent($org, [
            'start_date' => now()->subDay(),
            'end_date' => now()->addDay(),
        ]);

        $this->makeRegistration($started, EventRegistration::STATUS_PENDING);
        $this->makeRegistration($started, EventRegistration::STATUS_CONFIRMED);
        $this->makeRegistration($started, EventRegistration::STATUS_REJECTED);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'registrations']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.events.0.applicants', 3)
            ->assertJsonPath('data.snapshot.events.0.accepted', 1)
            ->assertJsonPath('data.snapshot.events.0.pending', 0)
            ->assertJsonPath('data.snapshot.events.0.rejected', 2)
            ->assertJsonPath('data.snapshot.totals.rejected', 2);
    }

    public function test_a_pending_registration_of_an_upcoming_event_stays_pending(): void
    {
        $org = $this->makeOrganization();
        $upcoming = $this->makeEvent($org, [
            'start_date' => now()->addDays(3),
            'end_date' => now()->addDays(4),
        ]);

        $this->makeRegistration($upcoming, EventRegistration::STATUS_PENDING);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'registrations']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.totals.pending', 1)
            ->assertJsonPath('data.snapshot.totals.rejected', 0);
    }

    public function test_cancelled_registrations_are_not_counted(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org);

        $this->makeRegistration($event, EventRegistration::STATUS_CANCELLED);
        $this->makeRegistration($event, EventRegistration::STATUS_CONFIRMED);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'registrations']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.totals.applicants', 1);
    }

    // -- Participants ----------------------------------------------

    public function test_participants_are_the_accepted_ones_by_city_and_major(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org);

        $this->makeRegistration($event, EventRegistration::STATUS_CONFIRMED, ['city' => 'irbid', 'major' => 'it']);
        $this->makeRegistration($event, EventRegistration::STATUS_CONFIRMED, ['city' => 'irbid', 'major' => 'design']);
        $this->makeRegistration($event, EventRegistration::STATUS_CONFIRMED);
        // Not accepted: never counted here.
        $this->makeRegistration($event, EventRegistration::STATUS_PENDING, ['city' => 'irbid', 'major' => 'it']);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'participants']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.total', 3)
            ->assertJsonPath('data.snapshot.by_city.0.key', 'irbid')
            ->assertJsonPath('data.snapshot.by_city.0.count', 2)
            ->assertJsonPath('data.snapshot.by_city.0.percent', 66.7)
            ->assertJsonPath('data.snapshot.by_city.1.key', 'unspecified')
            ->assertJsonPath('data.snapshot.by_city.1.label', 'غير محدد')
            ->assertJsonPath('data.snapshot.by_city.1.count', 1)
            ->assertJsonCount(3, 'data.snapshot.by_major')
            ->assertJsonPath('data.snapshot.by_major.0.key', 'design')
            ->assertJsonPath('data.snapshot.by_major.0.percent', 33.3);
    }

    // -- Engagement ------------------------------------------------

    public function test_engagement_has_views_saves_shares_applicants_and_conversion(): void
    {
        $org = $this->makeOrganization();
        $a = $this->makeEvent($org, ['title' => 'Event A']);
        $this->makeEvent($org, ['title' => 'Event B']);

        $this->makeView($a);
        $this->makeView($a);
        $this->makeRegistration($a, EventRegistration::STATUS_CONFIRMED);
        EventShare::create(['event_id' => $a->id, 'user_id' => null]);
        SavedOpportunity::create(['event_id' => $a->id, 'user_id' => User::factory()->create()->id]);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'engagement']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.events.0.event.title', 'Event A')
            ->assertJsonPath('data.snapshot.events.0.views', 2)
            ->assertJsonPath('data.snapshot.events.0.applicants', 1)
            ->assertJsonPath('data.snapshot.events.0.conversion_rate', 50)
            ->assertJsonPath('data.snapshot.events.0.save_rate', 50)
            ->assertJsonPath('data.snapshot.events.0.share_rate', 50)
            ->assertJsonPath('data.snapshot.events.1.conversion_rate', 0)
            ->assertJsonPath('data.snapshot.events.1.save_rate', 0)
            ->assertJsonPath('data.snapshot.totals.save_rate', 50)
            ->assertJsonPath('data.snapshot.totals.share_rate', 50)
            ->assertJsonPath('data.snapshot.totals.views', 2)
            ->assertJsonPath('data.snapshot.totals.conversion_rate', 50);
    }

    // -- Comprehensive ---------------------------------------------

    public function test_comprehensive_covers_published_and_completed_events_only(): void
    {
        $org = $this->makeOrganization();
        $a = $this->makeEvent($org, ['title' => 'Event A']);
        $b = $this->makeEvent($org, ['title' => 'Event B']);
        $done = $this->makeEvent($org, ['title' => 'Event D', 'status' => Event::STATUS_COMPLETED]);
        $draft = $this->makeEvent($org, ['title' => 'Event C', 'status' => Event::STATUS_DRAFT]);

        $this->makeView($a);
        $this->makeView($b);
        $this->makeView($draft);
        $this->makeRegistration($a, EventRegistration::STATUS_CONFIRMED);
        $this->makeRegistration($b, EventRegistration::STATUS_PENDING);
        $this->makeRegistration($done, EventRegistration::STATUS_CONFIRMED);
        $this->makeRegistration($draft, EventRegistration::STATUS_CONFIRMED);

        Sanctum::actingAs($org, ['*'], 'organization');

        // An event sent with this type is ignored: it always covers all events.
        $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'comprehensive', 'event' => $a->slug]))
            ->assertStatus(201)
            ->assertJsonPath('data.event', null)
            ->assertJsonPath('data.snapshot.totals.events_count', 3)
            ->assertJsonPath('data.snapshot.totals.views', 2)
            ->assertJsonPath('data.snapshot.totals.applicants', 3)
            ->assertJsonPath('data.snapshot.totals.accepted', 2)
            ->assertJsonPath('data.snapshot.totals.pending', 1)
            ->assertJsonPath('data.snapshot.totals.conversion_rate', 150)
            ->assertJsonPath('data.snapshot.totals.acceptance_rate', 66.7)
            ->assertJsonCount(3, 'data.snapshot.events')
            ->assertJsonPath('data.snapshot.participants.total', 2);

        $this->assertNull(Report::first()->event_id);
    }

    // -- Period ----------------------------------------------------

    public function test_periods_become_fixed_dates_in_amman_time(): void
    {
        // Wednesday 9 December 2026: the week started on Sunday the 6th.
        $this->travelTo(Carbon::parse('2026-12-09 10:00:00', 'Asia/Amman'));

        $org = $this->makeOrganization();
        Sanctum::actingAs($org, ['*'], 'organization');

        $expected = [
            'this_week' => ['2026-12-06', '2026-12-09'],
            'this_month' => ['2026-12-01', '2026-12-09'],
            'last_3_months' => ['2026-09-09', '2026-12-09'],
            'this_year' => ['2026-01-01', '2026-12-09'],
        ];

        foreach ($expected as $periodType => [$start, $end]) {
            $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'comprehensive', 'period_type' => $periodType]))
                ->assertStatus(201)
                ->assertJsonPath('data.period.type', $periodType)
                ->assertJsonPath('data.period.start_date', $start)
                ->assertJsonPath('data.period.end_date', $end);
        }

        $this->postJson('/api/v1/org/reports', $this->payload([
            'type' => 'comprehensive',
            'period_type' => 'custom',
            'start_date' => '2026-11-01',
            'end_date' => '2026-11-30',
        ]))
            ->assertStatus(201)
            ->assertJsonPath('data.period.start_date', '2026-11-01')
            ->assertJsonPath('data.period.end_date', '2026-11-30');
    }

    public function test_every_number_is_filtered_by_its_own_date(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org);

        // Inside this month.
        $this->makeView($event);
        EventShare::create(['event_id' => $event->id, 'user_id' => null]);
        $this->makeRegistration($event, EventRegistration::STATUS_CONFIRMED);

        // Two months ago: outside the period.
        $this->makeView($event, now('Asia/Amman')->subDays(60)->toDateString());
        $oldShare = EventShare::create(['event_id' => $event->id, 'user_id' => null]);
        $oldShare->forceFill(['created_at' => now()->subDays(60)])->save();
        $this->makeRegistration($event, EventRegistration::STATUS_CONFIRMED, ['registered_at' => now()->subDays(60)]);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'comprehensive', 'period_type' => 'this_month']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.totals.views', 1)
            ->assertJsonPath('data.snapshot.totals.shares', 1)
            ->assertJsonPath('data.snapshot.totals.applicants', 1);
    }

    // -- Saved report never changes --------------------------------

    public function test_a_saved_report_keeps_its_numbers(): void
    {
        $org = $this->makeOrganization();
        $event = $this->makeEvent($org);

        Sanctum::actingAs($org, ['*'], 'organization');

        $id = $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'comprehensive']))
            ->assertStatus(201)
            ->assertJsonPath('data.snapshot.totals.applicants', 0)
            ->json('data.id');

        $this->makeRegistration($event, EventRegistration::STATUS_CONFIRMED);
        $this->makeView($event);

        $this->getJson("/api/v1/org/reports/{$id}")
            ->assertOk()
            ->assertJsonPath('data.snapshot.totals.applicants', 0)
            ->assertJsonPath('data.snapshot.totals.views', 0);
    }

    // -- Validation ------------------------------------------------

    public function test_the_report_name_is_required(): void
    {
        Sanctum::actingAs($this->makeOrganization(), ['*'], 'organization');

        $this->postJson('/api/v1/org/reports', $this->payload(['name' => '']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['name']);
    }

    public function test_event_performance_needs_an_event(): void
    {
        Sanctum::actingAs($this->makeOrganization(), ['*'], 'organization');

        $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'event_performance']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['event']);
    }

    public function test_an_event_of_another_organization_is_refused(): void
    {
        $owner = $this->makeOrganization();
        $foreign = $this->makeEvent($owner);
        $other = $this->makeOrganization('other@example.com', 'other-organization');

        Sanctum::actingAs($other, ['*'], 'organization');

        $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'event_performance', 'event' => $foreign->slug]))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['event']);

        $this->assertSame(0, Report::count());
    }

    public function test_an_event_that_is_not_published_or_completed_is_refused(): void
    {
        $org = $this->makeOrganization();
        $draft = $this->makeEvent($org, ['status' => Event::STATUS_DRAFT]);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'event_performance', 'event' => $draft->slug]))
            ->assertStatus(422);

        $this->assertSame(0, Report::count());
    }

    public function test_a_custom_period_needs_valid_dates(): void
    {
        Sanctum::actingAs($this->makeOrganization(), ['*'], 'organization');

        $custom = ['type' => 'comprehensive', 'period_type' => 'custom'];

        $this->postJson('/api/v1/org/reports', $this->payload($custom))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['start_date', 'end_date']);

        $this->postJson('/api/v1/org/reports', $this->payload($custom + ['start_date' => '2026-11-10', 'end_date' => '2026-11-01']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['end_date']);

        $this->postJson('/api/v1/org/reports', $this->payload($custom + ['start_date' => '2026-11-10', 'end_date' => '2026-11-10']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['end_date']);
    }

    public function test_type_period_and_format_must_be_known_values(): void
    {
        Sanctum::actingAs($this->makeOrganization(), ['*'], 'organization');

        $this->postJson('/api/v1/org/reports', $this->payload(['type' => 'secret', 'period_type' => 'forever', 'format' => 'word']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['type', 'period_type', 'format']);
    }

    // -- List ------------------------------------------------------

    public function test_the_list_pages_by_six_and_carries_the_summary_cards(): void
    {
        $org = $this->makeOrganization();
        $a = $this->makeEvent($org, ['title' => 'Event A']);
        $b = $this->makeEvent($org, ['title' => 'Event B']);
        $this->makeEvent($org, ['title' => 'Event C', 'status' => Event::STATUS_DRAFT]);

        foreach (range(1, 8) as $i) {
            $this->makeReport($org, "Report {$i}", $i <= 5 ? 'registrations' : 'engagement', match (true) {
                $i <= 2 => $a,
                $i === 3 => $b,
                default => null,
            });
        }

        // Another organization's report is never listed or counted.
        $other = $this->makeOrganization('other@example.com', 'other-organization');
        $this->makeReport($other, 'Foreign report', 'comprehensive');

        Sanctum::actingAs($org, ['*'], 'organization');

        $first = $this->getJson('/api/v1/org/reports')->assertOk();
        $this->assertCount(6, $first->json('data'));
        $first->assertJsonPath('meta.per_page', 6)
            ->assertJsonPath('meta.total', 8)
            ->assertJsonPath('meta.summary.total_reports', 8)
            ->assertJsonPath('meta.summary.reports_this_month', 8)
            ->assertJsonPath('meta.summary.events_with_reports.count', 2)
            ->assertJsonPath('meta.summary.events_with_reports.total', 3)
            ->assertJsonPath('meta.summary.most_used_type.type', 'registrations')
            ->assertJsonPath('meta.summary.most_used_type.count', 5);

        $this->assertNotNull($first->json('meta.summary.last_report_at'));
        $this->assertCount(2, $this->getJson('/api/v1/org/reports?page=2')->assertOk()->json('data'));
    }

    public function test_the_summary_is_empty_for_an_organization_without_reports(): void
    {
        $org = $this->makeOrganization();
        $this->makeEvent($org);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->getJson('/api/v1/org/reports')
            ->assertOk()
            ->assertJsonPath('meta.summary.total_reports', 0)
            ->assertJsonPath('meta.summary.reports_this_month', 0)
            ->assertJsonPath('meta.summary.last_report_at', null)
            ->assertJsonPath('meta.summary.events_with_reports.count', 0)
            ->assertJsonPath('meta.summary.events_with_reports.total', 1)
            ->assertJsonPath('meta.summary.most_used_type', null);
    }

    public function test_the_list_can_be_searched_filtered_and_sorted(): void
    {
        $org = $this->makeOrganization();
        $a = $this->makeEvent($org, ['title' => 'Event A']);
        $b = $this->makeEvent($org, ['title' => 'Event B']);

        $this->makeReport($org, 'Spring summary', 'registrations', $a);
        $this->makeReport($org, 'Alpha engagement', 'engagement', $b);
        $this->makeReport($org, 'Zeta engagement', 'engagement', $a);

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->assertCount(1, $this->getJson('/api/v1/org/reports?search=Spring')->json('data'));
        // The search also looks at the title of the report's event.
        $this->assertCount(2, $this->getJson('/api/v1/org/reports?search=' . rawurlencode('Event A'))->json('data'));
        $this->assertCount(2, $this->getJson('/api/v1/org/reports?type=engagement')->json('data'));
        $this->assertCount(2, $this->getJson('/api/v1/org/reports?event=' . $a->slug)->json('data'));
        $this->assertCount(0, $this->getJson('/api/v1/org/reports?event=no-such-event')->json('data'));

        $this->getJson('/api/v1/org/reports?sort=name')
            ->assertJsonPath('data.0.name', 'Alpha engagement')
            ->assertJsonPath('data.2.name', 'Zeta engagement');

        $this->getJson('/api/v1/org/reports?sort=oldest')
            ->assertJsonPath('data.0.name', 'Spring summary');

        $this->getJson('/api/v1/org/reports')
            ->assertJsonPath('data.0.name', 'Zeta engagement');
    }

    public function test_the_list_does_not_carry_the_numbers(): void
    {
        $org = $this->makeOrganization();
        $this->makeReport($org, 'Some report', 'comprehensive');

        Sanctum::actingAs($org, ['*'], 'organization');

        $this->getJson('/api/v1/org/reports')
            ->assertOk()
            ->assertJsonMissingPath('data.0.snapshot');
    }

    // -- Form options ----------------------------------------------

    public function test_options_list_only_the_events_a_report_can_be_made_for(): void
    {
        $org = $this->makeOrganization();
        $this->makeEvent($org, ['title' => 'Published event']);
        $this->makeEvent($org, ['title' => 'Completed event', 'status' => Event::STATUS_COMPLETED]);
        $this->makeEvent($org, ['title' => 'Draft event', 'status' => Event::STATUS_DRAFT]);

        $other = $this->makeOrganization('other@example.com', 'other-organization');
        $this->makeEvent($other, ['title' => 'Foreign event']);

        Sanctum::actingAs($org, ['*'], 'organization');

        $response = $this->getJson('/api/v1/org/reports/options')
            ->assertOk()
            ->assertJsonPath('data.types.0', 'event_performance')
            ->assertJsonPath('data.formats', ['pdf', 'excel'])
            ->assertJsonCount(5, 'data.period_types');

        $this->assertSame(['Completed event', 'Published event'], array_column($response->json('data.events'), 'title'));
    }

    // -- Preview, rename, delete -----------------------------------

    public function test_a_report_can_be_previewed_renamed_and_deleted(): void
    {
        $org = $this->makeOrganization();
        Sanctum::actingAs($org, ['*'], 'organization');

        $id = $this->postJson('/api/v1/org/reports', $this->payload(['name' => 'First name', 'type' => 'comprehensive']))
            ->assertStatus(201)
            ->json('data.id');

        $this->getJson("/api/v1/org/reports/{$id}")
            ->assertOk()
            ->assertJsonPath('data.name', 'First name')
            ->assertJsonPath('data.format', 'pdf')
            ->assertJsonStructure(['data' => ['snapshot' => ['totals', 'events', 'participants']]]);

        $this->patchJson("/api/v1/org/reports/{$id}", ['name' => 'Better name'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Better name');
        $this->assertSame('Better name', Report::find($id)->name);

        $this->patchJson("/api/v1/org/reports/{$id}", ['name' => ''])->assertStatus(422);

        $this->deleteJson("/api/v1/org/reports/{$id}")->assertOk();
        $this->assertNull(Report::find($id));
        $this->getJson("/api/v1/org/reports/{$id}")->assertStatus(404);
    }

    public function test_another_organization_cannot_touch_the_report(): void
    {
        $owner = $this->makeOrganization();
        $report = $this->makeReport($owner, 'Private report', 'comprehensive');
        $other = $this->makeOrganization('other@example.com', 'other-organization');

        Sanctum::actingAs($other, ['*'], 'organization');

        $this->getJson("/api/v1/org/reports/{$report->id}")->assertStatus(403);
        $this->patchJson("/api/v1/org/reports/{$report->id}", ['name' => 'Stolen'])->assertStatus(403);
        $this->deleteJson("/api/v1/org/reports/{$report->id}")->assertStatus(403);

        $this->assertSame('Private report', $report->fresh()->name);
    }

    // -- Who can call ----------------------------------------------

    public function test_reports_need_an_organization_token(): void
    {
        $this->getJson('/api/v1/org/reports')->assertStatus(401);

        Sanctum::actingAs(User::factory()->create());

        $this->assertContains($this->getJson('/api/v1/org/reports')->getStatusCode(), [401, 403]);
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
            'type' => 'comprehensive',
            'period_type' => 'this_month',
            'format' => 'pdf',
        ], $overrides);
    }

    private function makeOrganization(
        string $email = 'org@example.com',
        string $slug = 'test-organization'
    ): Organization {
        return Organization::create([
            'name' => 'Test Organization',
            'slug' => $slug,
            'email' => $email,
            'password' => 'Password123',
            'status' => Organization::STATUS_APPROVED,
        ]);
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

    /**
     * A registration of a new student. $profile sets the student's city / major.
     *
     * @param  array<string, mixed>  $profile  city, major and/or registered_at
     */
    private function makeRegistration(Event $event, string $status, array $profile = []): EventRegistration
    {
        $registeredAt = $profile['registered_at'] ?? null;
        unset($profile['registered_at']);

        $student = User::factory()->create($profile);

        return EventRegistration::create(array_filter([
            'event_id' => $event->id,
            'user_id' => $student->id,
            'status' => $status,
            'registered_at' => $registeredAt,
        ]));
    }

    private function makeView(Event $event, ?string $date = null): EventView
    {
        return EventView::create([
            'event_id' => $event->id,
            'user_id' => User::factory()->create()->id,
            'viewed_on' => $date ?? now('Asia/Amman')->toDateString(),
        ]);
    }

    private function makeReport(Organization $org, string $name, string $type, ?Event $event = null): Report
    {
        return Report::create([
            'organization_id' => $org->id,
            'name' => $name,
            'type' => $type,
            'event_id' => $event?->id,
            'period_type' => 'this_month',
            'start_date' => now('Asia/Amman')->startOfMonth()->toDateString(),
            'end_date' => now('Asia/Amman')->toDateString(),
            'format' => 'pdf',
            'data' => [],
            'generated_at' => now(),
        ]);
    }
}