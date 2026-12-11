<?php

namespace Tests\Feature;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventView;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminDashboardTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // 12:00 in Amman on Thursday 10 Dec 2026. "This month" starts on
        // 1 Dec (Amman); the period before it is the same length earlier.
        Carbon::setTestNow(Carbon::parse('2026-12-10 09:00:00', 'UTC'));
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();

        parent::tearDown();
    }

    // -- Who can call ----------------------------------------------

    public function test_only_admins_can_open_the_dashboard(): void
    {
        $this->getJson('/api/v1/admin/dashboard')->assertStatus(401);

        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_USER]));
        $this->getJson('/api/v1/admin/dashboard')->assertStatus(403);
    }

    public function test_the_period_and_the_range_are_validated(): void
    {
        $this->actAsAdmin();

        $this->getJson('/api/v1/admin/dashboard?period=forever')->assertStatus(422);
        $this->getJson('/api/v1/admin/dashboard?range=10y')->assertStatus(422);
        $this->getJson('/api/v1/admin/dashboard?period=this_week&range=1y')->assertOk();
    }

    public function test_an_empty_platform_answers_with_zeros_and_no_invented_changes(): void
    {
        $this->actAsAdmin();

        $response = $this->getJson('/api/v1/admin/dashboard')->assertOk();

        $response->assertJsonPath('data.period.key', 'this_month')
            ->assertJsonPath('data.overview.cards.total_participants.value', 0)
            ->assertJsonPath('data.overview.cards.total_participants.change', null)
            ->assertJsonPath('data.overview.cards.total_registrations.value', 0)
            ->assertJsonPath('data.analytics.by_type.total', 0)
            ->assertJsonPath('data.analytics.top_events', [])
            ->assertJsonPath('data.analytics.top_organizations', []);

        $this->assertCount(4, $response->json('data.analytics.funnel'));
    }

    // -- The cards -------------------------------------------------

    public function test_the_cards_count_participants_organizations_and_users(): void
    {
        $this->actAsAdmin();

        $this->makeStudent('2026-12-05 10:00:00');
        $this->makeStudent('2026-12-06 10:00:00');
        $this->makeStudent('2026-11-25 10:00:00');          // the period before
        $this->makeStudent('2026-08-01 10:00:00');          // long ago
        $this->makeOrganization('Approved Org', Organization::STATUS_APPROVED, '2026-12-02 10:00:00');
        $this->makeOrganization('Waiting Org', Organization::STATUS_PENDING, '2026-11-26 10:00:00', true);
        // Registered but never sent its request: counted nowhere.
        $this->makeOrganization('Unfinished Org', Organization::STATUS_PENDING, '2026-12-03 10:00:00');

        $cards = $this->getJson('/api/v1/admin/dashboard')->assertOk()->json('data.overview.cards');

        // The admin account is not a participant.
        $this->assertSame(4, $cards['total_participants']['value']);
        $this->assertSame(2, $cards['total_participants']['new']);
        $this->assertEquals(100.0, $cards['total_participants']['change']);

        $this->assertSame(2, $cards['total_organizations']['value']);
        $this->assertSame(1, $cards['total_organizations']['new']);
        $this->assertEquals(0.0, $cards['total_organizations']['change']);

        $this->assertSame(6, $cards['total_users']['value']);
        $this->assertSame(3, $cards['total_users']['new']);
    }

    public function test_a_change_is_null_when_the_period_before_is_empty(): void
    {
        $this->actAsAdmin();
        $this->makeStudent('2026-12-05 10:00:00');

        $this->getJson('/api/v1/admin/dashboard')
            ->assertOk()
            ->assertJsonPath('data.overview.cards.total_participants.new', 1)
            ->assertJsonPath('data.overview.cards.total_participants.change', null);
    }

    public function test_the_registrations_card_leaves_cancelled_ones_out(): void
    {
        $this->actAsAdmin();
        $event = $this->makeEvent($this->approvedOrganization(), Event::STATUS_PUBLISHED);

        $this->register($event, EventRegistration::STATUS_CONFIRMED, '2026-12-05 10:00:00');
        $this->register($event, EventRegistration::STATUS_PENDING, '2026-12-06 10:00:00');
        $this->register($event, EventRegistration::STATUS_CANCELLED, '2026-12-06 11:00:00');
        $this->register($event, EventRegistration::STATUS_REJECTED, '2026-11-25 10:00:00');

        $card = $this->getJson('/api/v1/admin/dashboard')->assertOk()->json('data.overview.cards.total_registrations');

        $this->assertSame(3, $card['value']);
        $this->assertSame(2, $card['new']);
        $this->assertEquals(100.0, $card['change']);
    }

    public function test_today_only_counts_what_happened_today_in_amman(): void
    {
        $this->actAsAdmin();

        // Stored times are Amman times (the platform time zone).
        $this->makeStudent('2026-12-10 08:00:00');   // today
        $this->makeStudent('2026-12-09 23:00:00');   // yesterday
        $this->makeStudent('2026-12-10 01:00:00');   // today, just after midnight

        $this->getJson('/api/v1/admin/dashboard?period=today')
            ->assertOk()
            ->assertJsonPath('data.overview.cards.total_participants.new', 2);
    }

    // -- Growth chart ----------------------------------------------

    public function test_the_growth_chart_has_the_new_ones_of_each_point(): void
    {
        $this->actAsAdmin();
        $this->makeStudent('2026-12-10 05:00:00');
        $this->makeStudent('2026-12-10 06:00:00');
        $this->makeStudent('2026-12-08 06:00:00');

        $growth = $this->getJson('/api/v1/admin/dashboard?range=7d')->assertOk()->json('data.overview.growth');

        $this->assertSame('7d', $growth['range']);
        $this->assertCount(7, $growth['labels']);
        $this->assertCount(7, $growth['users']);
        $this->assertSame(2, $growth['users'][6]);   // today
        $this->assertSame(1, $growth['users'][4]);   // 8 Dec
        $this->assertSame(3, array_sum($growth['users']));
        $this->assertSame(0, array_sum($growth['registrations']));
    }

    public function test_every_range_has_its_own_number_of_points(): void
    {
        $this->actAsAdmin();

        foreach (['7d' => 7, '30d' => 30, '3m' => 12, '1y' => 12] as $range => $points) {
            $this->assertCount(
                $points,
                $this->getJson("/api/v1/admin/dashboard?range={$range}")->json('data.overview.growth.labels'),
                $range
            );
        }

        $this->assertSame('3m', $this->getJson('/api/v1/admin/dashboard')->json('data.overview.growth.range'));
    }

    // -- Analytics -------------------------------------------------

    public function test_events_by_type_count_published_and_completed_only(): void
    {
        $this->actAsAdmin();
        $org = $this->approvedOrganization();

        $this->makeEvent($org, Event::STATUS_PUBLISHED, Event::TYPE_WORKSHOP);
        $this->makeEvent($org, Event::STATUS_COMPLETED, Event::TYPE_WORKSHOP);
        $this->makeEvent($org, Event::STATUS_PUBLISHED, Event::TYPE_COMPETITION);
        $this->makeEvent($org, Event::STATUS_PENDING_REVIEW, Event::TYPE_COURSE);
        $this->makeEvent($org, Event::STATUS_DRAFT, Event::TYPE_COURSE);
        $this->makeEvent($org, Event::STATUS_REJECTED, Event::TYPE_EVENT);

        $byType = $this->getJson('/api/v1/admin/dashboard')->assertOk()->json('data.analytics.by_type');

        $this->assertSame(3, $byType['total']);
        $this->assertSame(
            ['event' => 0, 'workshop' => 2, 'competition' => 1, 'course' => 0],
            collect($byType['items'])->pluck('count', 'type')->all()
        );
    }

    public function test_the_funnel_steps_and_the_rate_of_each_from_the_one_before(): void
    {
        $this->actAsAdmin();
        $org = $this->approvedOrganization();
        $running = $this->makeEvent($org, Event::STATUS_PUBLISHED);
        $finished = $this->makeEvent($org, Event::STATUS_COMPLETED);

        // 8 views this month, 1 long ago.
        foreach (range(1, 8) as $i) {
            $this->recordView($running, '2026-12-05');
        }
        $this->recordView($running, '2026-09-05');

        // 4 registrations (+1 cancelled, left out), 2 accepted, 1 of them in a finished event.
        $this->register($running, EventRegistration::STATUS_CONFIRMED, '2026-12-05 10:00:00');
        $this->register($finished, EventRegistration::STATUS_CONFIRMED, '2026-12-05 11:00:00');
        $this->register($running, EventRegistration::STATUS_PENDING, '2026-12-06 10:00:00');
        $this->register($running, EventRegistration::STATUS_REJECTED, '2026-12-06 11:00:00');
        $this->register($running, EventRegistration::STATUS_CANCELLED, '2026-12-06 12:00:00');

        $funnel = collect($this->getJson('/api/v1/admin/dashboard')->assertOk()->json('data.analytics.funnel'))
            ->keyBy('key');

        $this->assertSame(8, $funnel['views']['count']);
        $this->assertNull($funnel['views']['rate']);
        $this->assertSame(4, $funnel['registrations']['count']);
        $this->assertEquals(50.0, $funnel['registrations']['rate']);
        $this->assertSame(2, $funnel['accepted']['count']);
        $this->assertEquals(50.0, $funnel['accepted']['rate']);
        $this->assertSame(1, $funnel['participated']['count']);
        $this->assertEquals(50.0, $funnel['participated']['rate']);
    }

    public function test_the_funnel_rate_is_null_when_the_step_before_is_empty(): void
    {
        $this->actAsAdmin();

        $funnel = collect($this->getJson('/api/v1/admin/dashboard')->json('data.analytics.funnel'));

        $this->assertSame([null, null, null, null], $funnel->pluck('rate')->all());
    }

    public function test_the_top_events_are_the_fullest_and_skip_events_without_capacity(): void
    {
        $this->actAsAdmin();
        $org = $this->approvedOrganization();

        $big = $this->makeEvent($org, Event::STATUS_PUBLISHED, Event::TYPE_COMPETITION, ['capacity' => 4, 'title' => 'Big Hack']);
        $small = $this->makeEvent($org, Event::STATUS_COMPLETED, Event::TYPE_WORKSHOP, ['capacity' => 10, 'title' => 'Small Lab']);
        $open = $this->makeEvent($org, Event::STATUS_PUBLISHED, Event::TYPE_WORKSHOP, ['title' => 'No Limit']);
        $pending = $this->makeEvent($org, Event::STATUS_PENDING_REVIEW, Event::TYPE_WORKSHOP, ['capacity' => 5]);

        foreach (range(1, 3) as $i) {
            $this->register($big, EventRegistration::STATUS_CONFIRMED, '2026-12-05 10:00:00');
        }
        $this->register($big, EventRegistration::STATUS_PENDING, '2026-12-05 10:00:00');   // not accepted
        $this->register($small, EventRegistration::STATUS_CONFIRMED, '2026-12-05 10:00:00');
        $this->register($open, EventRegistration::STATUS_CONFIRMED, '2026-12-05 10:00:00');
        $this->register($pending, EventRegistration::STATUS_CONFIRMED, '2026-12-05 10:00:00');

        $top = $this->getJson('/api/v1/admin/dashboard')->assertOk()->json('data.analytics.top_events');

        $this->assertSame(['Big Hack', 'Small Lab'], array_column($top, 'title'));
        $this->assertSame(3, $top[0]['accepted_count']);
        $this->assertSame(4, $top[0]['capacity']);
        $this->assertEquals(75.0, $top[0]['fill_rate']);
        $this->assertEquals(10.0, $top[1]['fill_rate']);
    }

    public function test_the_events_over_time_series_follow_the_days_of_the_period(): void
    {
        $this->actAsAdmin();
        $org = $this->approvedOrganization();

        $running = $this->makeEvent($org, Event::STATUS_PUBLISHED, Event::TYPE_WORKSHOP, [
            'start_date' => '2026-12-04 00:00:00', 'end_date' => '2026-12-06 00:00:00',
        ]);
        $this->setCreatedAt($running, '2026-12-03 10:00:00');
        $done = $this->makeEvent($org, Event::STATUS_COMPLETED, Event::TYPE_WORKSHOP, [
            'start_date' => '2026-12-02 00:00:00', 'end_date' => '2026-12-02 12:00:00',
        ]);
        $this->setCreatedAt($done, '2026-12-01 10:00:00');
        $draft = $this->makeEvent($org, Event::STATUS_DRAFT);
        $this->setCreatedAt($draft, '2026-12-03 10:00:00');

        $series = $this->getJson('/api/v1/admin/dashboard?period=this_week')->assertOk()->json('data.analytics.events_over_time');

        // This week started on Sunday 6 Dec: Dec 6 to Dec 10.
        $this->assertCount(5, $series['labels']);
        $this->assertSame('Dec 6', $series['labels'][0]);
        $this->assertSame('Dec 10', $series['labels'][4]);
        $this->assertSame([1, 0, 0, 0, 0], $series['active']);
        $this->assertSame([0, 0, 0, 0, 0], $series['created']);

        $month = $this->getJson('/api/v1/admin/dashboard?period=this_month')->json('data.analytics.events_over_time');

        $this->assertCount(10, $month['labels']);
        $this->assertSame(2, array_sum($month['created']));     // the draft is not counted
        $this->assertSame(1, array_sum($month['completed']));
        $this->assertSame(1, $month['completed'][1]);           // ended on 2 Dec
    }

    // -- Users overview --------------------------------------------

    public function test_the_users_overview_counts_total_new_and_active(): void
    {
        $this->actAsAdmin();

        $active = $this->makeStudent('2026-12-05 10:00:00');
        $idle = $this->makeStudent('2026-08-05 10:00:00');
        $org = $this->makeOrganization('Active Org', Organization::STATUS_APPROVED, '2026-10-01 10:00:00');
        $unfinished = $this->makeOrganization('Unfinished', Organization::STATUS_PENDING, '2026-12-03 10:00:00');

        $this->touchToken($active, '2026-12-08 10:00:00');
        $this->touchToken($active, '2026-12-09 10:00:00');          // the same person twice: once
        $this->touchToken($idle, '2026-09-01 10:00:00');            // used before the period
        $this->touchToken($org, '2026-12-07 10:00:00');
        $this->touchToken($unfinished, '2026-12-07 10:00:00');      // never finished: not counted

        $users = $this->getJson('/api/v1/admin/dashboard')->assertOk()->json('data.analytics.users_overview');

        $this->assertSame(3, $users['total']);       // 2 students + 1 organization
        $this->assertSame(1, $users['new']);
        $this->assertSame(2, $users['active']);
    }

    public function test_the_users_chart_has_the_running_total_and_the_new_participants(): void
    {
        $this->actAsAdmin();
        $this->makeStudent('2026-08-05 10:00:00');
        $this->makeStudent('2026-12-03 10:00:00');
        $this->makeStudent('2026-12-03 11:00:00');
        $this->makeStudent('2026-12-08 10:00:00');

        $chart = $this->getJson('/api/v1/admin/dashboard')->assertOk()->json('data.analytics.users_overview.chart');

        $this->assertCount(10, $chart['labels']);
        $this->assertSame(3, array_sum($chart['new_participants']));
        $this->assertSame(1, $chart['total_participants'][0]);      // 1 Dec: only the old one
        $this->assertSame(3, $chart['total_participants'][2]);      // 3 Dec: + 2
        $this->assertSame(4, $chart['total_participants'][9]);      // today: everyone
    }

    // -- Top organizations -----------------------------------------

    public function test_the_top_organizations_are_approved_ones_ranked_by_registrations(): void
    {
        $this->actAsAdmin();

        $busy = $this->makeOrganization('Busy Org', Organization::STATUS_APPROVED, '2026-10-01 10:00:00');
        $quiet = $this->makeOrganization('Quiet Org', Organization::STATUS_APPROVED, '2026-10-01 10:00:00');
        $none = $this->makeOrganization('No Events Org', Organization::STATUS_APPROVED, '2026-10-01 10:00:00');
        $rejected = $this->makeOrganization('Rejected Org', Organization::STATUS_REJECTED, '2026-10-01 10:00:00');

        $busyOne = $this->makeEvent($busy, Event::STATUS_PUBLISHED);
        $busyTwo = $this->makeEvent($busy, Event::STATUS_COMPLETED);
        $this->makeEvent($busy, Event::STATUS_DRAFT);                    // not an event of the platform yet
        $quietOne = $this->makeEvent($quiet, Event::STATUS_PUBLISHED);
        $this->makeEvent($rejected, Event::STATUS_PUBLISHED);

        $this->register($busyOne, EventRegistration::STATUS_CONFIRMED, '2026-12-05 10:00:00');
        $this->register($busyOne, EventRegistration::STATUS_PENDING, '2026-12-05 10:00:00');
        $this->register($busyTwo, EventRegistration::STATUS_CONFIRMED, '2026-12-05 10:00:00');
        $this->register($busyTwo, EventRegistration::STATUS_CANCELLED, '2026-12-05 10:00:00');
        $this->register($quietOne, EventRegistration::STATUS_CONFIRMED, '2026-12-05 10:00:00');

        $top = $this->getJson('/api/v1/admin/dashboard')->assertOk()->json('data.analytics.top_organizations');

        $this->assertSame(['Busy Org', 'Quiet Org'], array_column($top, 'name'));
        $this->assertSame(2, $top[0]['events_count']);
        $this->assertSame(3, $top[0]['registrations_count']);
        $this->assertSame(2, $top[0]['participants_count']);
        $this->assertSame('approved', $top[0]['status']);
        $this->assertSame(1, $top[1]['registrations_count']);
    }

    // -- Helpers ---------------------------------------------------

    private function actAsAdmin(): User
    {
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN, 'created_at' => '2026-01-01 10:00:00']);
        Sanctum::actingAs($admin);

        return $admin;
    }

    private function makeStudent(string $createdAt): User
    {
        return User::factory()->create(['role' => User::ROLE_USER, 'created_at' => $createdAt]);
    }

    private function makeOrganization(string $name, string $status, string $createdAt, bool $submitted = false): Organization
    {
        $organization = Organization::create([
            'name' => $name,
            'slug' => Str::slug($name) . '-' . Str::lower(Str::random(5)),
            'email' => Str::lower(Str::random(8)) . '@example.com',
            'password' => 'Password123',
            'type' => Organization::TYPE_COMPANY,
            'status' => $status,
            'verification_submitted_at' => $submitted ? $createdAt : null,
        ]);

        DB::table('organizations')->where('id', $organization->id)->update(['created_at' => $createdAt]);

        return $organization->fresh();
    }

    private function approvedOrganization(): Organization
    {
        return $this->makeOrganization('Org ' . Str::random(4), Organization::STATUS_APPROVED, '2026-01-01 10:00:00');
    }

    /**
     * @param  array<string, mixed>  $extra
     */
    private function makeEvent(Organization $org, string $status, string $type = Event::TYPE_WORKSHOP, array $extra = []): Event
    {
        $title = $extra['title'] ?? 'Event ' . Str::random(6);

        return Event::create(array_merge([
            'organization_id' => $org->id,
            'title' => $title,
            'slug' => Str::slug($title) . '-' . Str::lower(Str::random(5)),
            'description' => 'A test event.',
            'type' => $type,
            'status' => $status,
        ], $extra));
    }

    private function setCreatedAt(Event $event, string $createdAt): void
    {
        DB::table('events')->where('id', $event->id)->update(['created_at' => $createdAt]);
    }

    private function register(Event $event, string $status, string $registeredAt): EventRegistration
    {
        return EventRegistration::create([
            'event_id' => $event->id,
            'user_id' => User::factory()->create(['role' => User::ROLE_USER, 'created_at' => '2026-01-01 10:00:00'])->id,
            'status' => $status,
            'registered_at' => $registeredAt,
        ]);
    }

    private function recordView(Event $event, string $day): void
    {
        EventView::create([
            'event_id' => $event->id,
            'user_id' => User::factory()->create(['role' => User::ROLE_USER, 'created_at' => '2026-01-01 10:00:00'])->id,
            'viewed_on' => $day,
        ]);
    }

    /** Creates a sign-in token for the account and marks when it was last used. */
    private function touchToken(User|Organization $account, string $usedAt): void
    {
        $account->createToken('test');

        DB::table('personal_access_tokens')
            ->where('tokenable_type', $account->getMorphClass())
            ->where('tokenable_id', $account->id)
            ->update(['last_used_at' => $usedAt]);
    }
}