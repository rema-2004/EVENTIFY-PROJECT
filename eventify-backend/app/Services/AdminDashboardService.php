<?php

namespace App\Services;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventView;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * The numbers of the admin dashboard (overview and analytics pages).
 *
 * Rules, the same as everywhere else in the admin side:
 * - "Participants" are the students (every student account). "Users" are
 *   the participants plus the organizations.
 * - An organization that never sent its verification request is not
 *   counted anywhere (Organization::registrationCompleted).
 * - Cancelled registrations are never counted.
 * - Days, weeks (Sunday first) and months are Asia/Amman. Stored dates are
 *   UTC, so every period is converted before it is used in a query.
 * - A change is the new items of the chosen period compared with the new
 *   items of the period of the same length right before it. It is null
 *   when there is nothing to compare with (never an invented percentage).
 */
class AdminDashboardService
{
    public const TIMEZONE = 'Asia/Amman';

    public const PERIODS = ['today', 'this_week', 'this_month', 'last_3_months', 'this_year'];
    public const DEFAULT_PERIOD = 'this_month';

    public const RANGES = ['7d', '30d', '3m', '1y'];
    public const DEFAULT_RANGE = '3m';

    private const TOP_EVENTS_LIMIT = 5;
    private const TOP_ORGANIZATIONS_LIMIT = 5;

    /** Events that are part of the platform numbers (reviewed and accepted). */
    private const LIVE_STATUSES = [Event::STATUS_PUBLISHED, Event::STATUS_COMPLETED];

    private const EVENT_TYPES = [
        Event::TYPE_EVENT,
        Event::TYPE_WORKSHOP,
        Event::TYPE_COMPETITION,
        Event::TYPE_COURSE,
    ];

    /**
     * @return array<string, mixed>
     */
    public function build(string $period, string $range): array
    {
        $window = $this->window($period);

        return [
            'period' => [
                'key' => $period,
                'from' => $window['from']->toIso8601String(),
                'to' => $window['to']->toIso8601String(),
                'previous_from' => $window['previous_from']->toIso8601String(),
                'previous_to' => $window['previous_to']->toIso8601String(),
            ],
            'overview' => [
                'cards' => $this->cards($window),
                'growth' => $this->growth($range),
            ],
            'analytics' => [
                'events_over_time' => $this->eventsOverTime($window),
                'by_type' => $this->byType(),
                'funnel' => $this->funnel($window),
                'top_events' => $this->topEvents(),
                'users_overview' => $this->usersOverview($window),
                'top_organizations' => $this->topOrganizations(),
            ],
        ];
    }

    // -- Period -----------------------------------------------------

    /**
     * The chosen period (from its start until now) and the period of the
     * same length right before it.
     *
     * @return array{from: Carbon, to: Carbon, previous_from: Carbon, previous_to: Carbon}
     */
    private function window(string $period): array
    {
        $now = Carbon::now(self::TIMEZONE);
        $today = $now->copy()->startOfDay();

        $from = match ($period) {
            'today' => $today,
            'this_week' => $now->copy()->startOfWeek(0),
            'last_3_months' => $today->copy()->subMonthsNoOverflow(3),
            'this_year' => $now->copy()->startOfYear(),
            default => $now->copy()->startOfMonth(),
        };

        $length = (int) abs($from->diffInSeconds($now));

        return [
            'from' => $from,
            'to' => $now,
            'previous_from' => $from->copy()->subSeconds($length),
            'previous_to' => $from->copy(),
        ];
    }

    // -- Overview ---------------------------------------------------

    /**
     * The 4 cards: the total now, the new ones in the period, and the
     * change against the period before.
     *
     * @param  array{from: Carbon, to: Carbon, previous_from: Carbon, previous_to: Carbon}  $window
     * @return array<string, array{value: int, new: int, change: float|null}>
     */
    private function cards(array $window): array
    {
        $students = fn () => User::query()->where('role', User::ROLE_USER);
        $organizations = fn () => Organization::registrationCompleted();
        $registrations = fn () => EventRegistration::query()
            ->where('status', '!=', EventRegistration::STATUS_CANCELLED);

        $count = fn ($query, string $column, Carbon $from, Carbon $to) => (int) $query()
            ->where($column, '>=', $this->utc($from))
            ->where($column, '<', $this->utc($to))
            ->count();

        $new = [
            'participants' => $count($students, 'created_at', $window['from'], $window['to']),
            'organizations' => $count($organizations, 'created_at', $window['from'], $window['to']),
            'registrations' => $count($registrations, 'registered_at', $window['from'], $window['to']),
        ];
        $before = [
            'participants' => $count($students, 'created_at', $window['previous_from'], $window['previous_to']),
            'organizations' => $count($organizations, 'created_at', $window['previous_from'], $window['previous_to']),
            'registrations' => $count($registrations, 'registered_at', $window['previous_from'], $window['previous_to']),
        ];

        $participantsTotal = (int) $students()->count();
        $organizationsTotal = (int) $organizations()->count();

        return [
            'total_users' => $this->card(
                $participantsTotal + $organizationsTotal,
                $new['participants'] + $new['organizations'],
                $before['participants'] + $before['organizations'],
            ),
            'total_organizations' => $this->card($organizationsTotal, $new['organizations'], $before['organizations']),
            'total_participants' => $this->card($participantsTotal, $new['participants'], $before['participants']),
            'total_registrations' => $this->card((int) $registrations()->count(), $new['registrations'], $before['registrations']),
        ];
    }

    /**
     * @return array{value: int, new: int, change: float|null}
     */
    private function card(int $value, int $new, int $before): array
    {
        return [
            'value' => $value,
            'new' => $new,
            'change' => $before === 0 ? null : round((($new - $before) / $before) * 100, 1),
        ];
    }

    /**
     * "Platform growth": the NEW users, registrations, organizations and
     * events in every point of the chart.
     *
     * @return array<string, mixed>
     */
    private function growth(string $range): array
    {
        $buckets = $this->growthBuckets($range);
        $since = $this->utc($buckets[0]['start']);

        $users = User::query()->where('role', User::ROLE_USER)->where('created_at', '>=', $since)->pluck('created_at')
            ->merge(Organization::registrationCompleted()->where('created_at', '>=', $since)->pluck('created_at'));

        $registrations = EventRegistration::query()
            ->where('status', '!=', EventRegistration::STATUS_CANCELLED)
            ->where('registered_at', '>=', $since)
            ->pluck('registered_at');

        $organizations = Organization::registrationCompleted()->where('created_at', '>=', $since)->pluck('created_at');

        $events = Event::query()
            ->whereIn('status', self::LIVE_STATUSES)
            ->where('created_at', '>=', $since)
            ->pluck('created_at');

        return [
            'range' => $range,
            'labels' => array_column($buckets, 'label'),
            'users' => $this->countInBuckets($users, $buckets),
            'registrations' => $this->countInBuckets($registrations, $buckets),
            'organizations' => $this->countInBuckets($organizations, $buckets),
            'events' => $this->countInBuckets($events, $buckets),
        ];
    }

    // -- Analytics --------------------------------------------------

    /**
     * Events per day (week or month for a long period): created (not
     * drafts), active (published or completed and running on that day) and
     * completed (ended on that day).
     *
     * @param  array{from: Carbon, to: Carbon, previous_from: Carbon, previous_to: Carbon}  $window
     * @return array<string, mixed>
     */
    private function eventsOverTime(array $window): array
    {
        $buckets = $this->periodBuckets($window['from'], $window['to']);
        $since = $this->utc($buckets[0]['start']);

        $created = Event::query()
            ->where('status', '!=', Event::STATUS_DRAFT)
            ->where('created_at', '>=', $since)
            ->pluck('created_at');

        $live = Event::query()
            ->whereIn('status', self::LIVE_STATUSES)
            ->whereNotNull('start_date')
            ->get(['status', 'start_date', 'end_date']);

        $active = [];
        $completed = [];

        foreach ($buckets as $bucket) {
            $active[] = $live->filter(function (Event $event) use ($bucket) {
                $start = $event->start_date->copy()->setTimezone(self::TIMEZONE);
                $end = ($event->end_date ?? $event->start_date)->copy()->setTimezone(self::TIMEZONE);

                return $start->lt($bucket['end']) && $end->gte($bucket['start']);
            })->count();

            $completed[] = $live->filter(function (Event $event) use ($bucket) {
                if ($event->status !== Event::STATUS_COMPLETED) {
                    return false;
                }

                $end = ($event->end_date ?? $event->start_date)->copy()->setTimezone(self::TIMEZONE);

                return $end->gte($bucket['start']) && $end->lt($bucket['end']);
            })->count();
        }

        return [
            'labels' => array_column($buckets, 'label'),
            'created' => $this->countInBuckets($created, $buckets),
            'active' => $active,
            'completed' => $completed,
        ];
    }

    /**
     * Published and completed events by type, always the 4 types.
     *
     * @return array{total: int, items: array<int, array{type: string, count: int}>}
     */
    private function byType(): array
    {
        $counts = Event::query()
            ->whereIn('status', self::LIVE_STATUSES)
            ->selectRaw('type, COUNT(*) as total')
            ->groupBy('type')
            ->pluck('total', 'type');

        $items = array_map(
            fn (string $type) => ['type' => $type, 'count' => (int) ($counts[$type] ?? 0)],
            self::EVENT_TYPES
        );

        return [
            'total' => array_sum(array_column($items, 'count')),
            'items' => $items,
        ];
    }

    /**
     * The participation path. Every step has its rate against the step
     * before it (null for the first, and when the step before is empty).
     *
     * - views: opens of an event page by a signed-in student
     * - registrations: not cancelled
     * - accepted: confirmed by the organization
     * - participated: accepted in an event that is completed
     *
     * @param  array{from: Carbon, to: Carbon, previous_from: Carbon, previous_to: Carbon}  $window
     * @return array<int, array{key: string, count: int, rate: float|null}>
     */
    private function funnel(array $window): array
    {
        $from = $this->utc($window['from']);
        $to = $this->utc($window['to']);

        $views = (int) EventView::query()
            ->whereBetween('viewed_on', [$window['from']->toDateString(), $window['to']->toDateString()])
            ->count();

        $registrations = fn () => EventRegistration::query()
            ->where('registered_at', '>=', $from)
            ->where('registered_at', '<', $to);

        $total = (int) $registrations()->where('status', '!=', EventRegistration::STATUS_CANCELLED)->count();
        $accepted = (int) $registrations()->where('status', EventRegistration::STATUS_CONFIRMED)->count();
        $participated = (int) $registrations()
            ->where('status', EventRegistration::STATUS_CONFIRMED)
            ->whereHas('event', fn ($q) => $q->where('status', Event::STATUS_COMPLETED))
            ->count();

        $steps = ['views' => $views, 'registrations' => $total, 'accepted' => $accepted, 'participated' => $participated];

        $result = [];
        $previous = null;

        foreach ($steps as $key => $count) {
            $result[] = [
                'key' => $key,
                'count' => $count,
                'rate' => ($previous === null || $previous === 0) ? null : round($count / $previous * 100, 1),
            ];
            $previous = $count;
        }

        return $result;
    }

    /**
     * The fullest published or completed events: accepted people against
     * the capacity. Events with no capacity are left out.
     *
     * @return array<int, array<string, mixed>>
     */
    private function topEvents(): array
    {
        $accepted = EventRegistration::query()
            ->where('status', EventRegistration::STATUS_CONFIRMED)
            ->selectRaw('event_id, COUNT(*) as total')
            ->groupBy('event_id')
            ->pluck('total', 'event_id');

        return Event::query()
            ->with('organization:id,name')
            ->whereIn('status', self::LIVE_STATUSES)
            ->where('capacity', '>', 0)
            ->get()
            ->map(function (Event $event) use ($accepted) {
                $count = (int) ($accepted[$event->id] ?? 0);

                return [
                    'slug' => $event->slug,
                    'title' => $event->title,
                    'type' => $event->type,
                    'status' => $event->status,
                    'organization' => $event->organization?->name,
                    'accepted_count' => $count,
                    'capacity' => (int) $event->capacity,
                    'fill_rate' => round(min($count / $event->capacity, 1) * 100, 1),
                ];
            })
            ->filter(fn (array $row) => $row['accepted_count'] > 0)
            ->sortByDesc('accepted_count')
            ->take(self::TOP_EVENTS_LIMIT)
            ->values()
            ->all();
    }

    /**
     * Users now and in the period. "Active" are the accounts (students
     * and organizations) whose sign-in token was used during the period.
     *
     * @param  array{from: Carbon, to: Carbon, previous_from: Carbon, previous_to: Carbon}  $window
     * @return array<string, mixed>
     */
    private function usersOverview(array $window): array
    {
        $from = $this->utc($window['from']);
        $to = $this->utc($window['to']);

        $students = fn () => User::query()->where('role', User::ROLE_USER);

        $participants = (int) $students()->count();
        $organizations = (int) Organization::registrationCompleted()->count();

        $newParticipants = (int) $students()->where('created_at', '>=', $from)->where('created_at', '<', $to)->count();
        $newOrganizations = (int) Organization::registrationCompleted()
            ->where('created_at', '>=', $from)->where('created_at', '<', $to)->count();

        $active = $this->activeAccounts($from, $to);

        // The chart: participants at the end of every point, and the new ones.
        $buckets = $this->periodBuckets($window['from'], $window['to']);
        $created = $students()->where('created_at', '>=', $this->utc($buckets[0]['start']))->pluck('created_at');
        $new = $this->countInBuckets($created, $buckets);

        $before = (int) $students()->where('created_at', '<', $this->utc($buckets[0]['start']))->count();
        $running = $before;
        $total = [];

        foreach ($new as $count) {
            $running += $count;
            $total[] = $running;
        }

        return [
            'total' => $participants + $organizations,
            'new' => $newParticipants + $newOrganizations,
            'active' => $active,
            'chart' => [
                'labels' => array_column($buckets, 'label'),
                'total_participants' => $total,
                'new_participants' => $new,
            ],
        ];
    }

    /**
     * Distinct students and organizations that used their token between
     * the two moments. Admins and organizations that never finished their
     * registration are not counted.
     */
    private function activeAccounts(Carbon $from, Carbon $to): int
    {
        $tokens = fn (string $type) => DB::table('personal_access_tokens')
            ->where('tokenable_type', $type)
            ->where('last_used_at', '>=', $from)
            ->where('last_used_at', '<', $to)
            ->distinct();

        $students = $tokens((new User())->getMorphClass())
            ->whereIn('tokenable_id', User::query()->where('role', User::ROLE_USER)->select('id'))
            ->count('tokenable_id');

        $organizations = $tokens((new Organization())->getMorphClass())
            ->whereIn('tokenable_id', Organization::registrationCompleted()->select('id'))
            ->count('tokenable_id');

        return (int) $students + (int) $organizations;
    }

    /**
     * The most active approved organizations: published and completed
     * events, registrations (not cancelled) and accepted people.
     *
     * @return array<int, array<string, mixed>>
     */
    private function topOrganizations(): array
    {
        $totals = DB::table('event_registrations as r')
            ->join('events as e', 'e.id', '=', 'r.event_id')
            ->whereNull('e.deleted_at')
            ->whereIn('e.status', self::LIVE_STATUSES)
            ->where('r.status', '!=', EventRegistration::STATUS_CANCELLED)
            ->selectRaw('e.organization_id, COUNT(*) as registrations, SUM(CASE WHEN r.status = ? THEN 1 ELSE 0 END) as participants', [EventRegistration::STATUS_CONFIRMED])
            ->groupBy('e.organization_id')
            ->get()
            ->keyBy('organization_id');

        return Organization::registrationCompleted()
            ->where('status', Organization::STATUS_APPROVED)
            ->withCount(['events as events_count' => fn ($q) => $q->whereIn('status', self::LIVE_STATUSES)])
            ->get()
            ->map(fn (Organization $organization) => [
                'id' => $organization->id,
                'name' => $organization->name,
                'events_count' => (int) $organization->events_count,
                'registrations_count' => (int) ($totals[$organization->id]->registrations ?? 0),
                'participants_count' => (int) ($totals[$organization->id]->participants ?? 0),
                'status' => $organization->status,
            ])
            ->filter(fn (array $row) => $row['events_count'] > 0)
            ->sortBy([['registrations_count', 'desc'], ['events_count', 'desc'], ['name', 'asc']])
            ->take(self::TOP_ORGANIZATIONS_LIMIT)
            ->values()
            ->all();
    }

    // -- Buckets ----------------------------------------------------

    /**
     * @return array<int, array{start: Carbon, end: Carbon, label: string}>
     */
    private function growthBuckets(string $range): array
    {
        $today = Carbon::now(self::TIMEZONE)->startOfDay();

        return match ($range) {
            '7d' => $this->daily($today, 7, 'D'),
            '30d' => $this->daily($today, 30, 'M j'),
            '1y' => $this->monthly($today, 12),
            default => $this->weekly($today, 12),
        };
    }

    /**
     * The points of a period: days up to 31 days, then weeks, then months.
     *
     * @return array<int, array{start: Carbon, end: Carbon, label: string}>
     */
    private function periodBuckets(Carbon $from, Carbon $to): array
    {
        $today = $to->copy()->startOfDay();
        $days = (int) abs($from->copy()->startOfDay()->diffInDays($today)) + 1;

        if ($days <= 31) {
            return $this->daily($today, $days, 'M j');
        }

        if ($days <= 120) {
            return $this->weekly($today, (int) ceil($days / 7));
        }

        return $this->monthly($today, (int) ceil($days / 30));
    }

    private function daily(Carbon $today, int $days, string $format): array
    {
        $buckets = [];

        for ($i = $days - 1; $i >= 0; $i--) {
            $start = $today->copy()->subDays($i);

            $buckets[] = ['start' => $start, 'end' => $start->copy()->addDay(), 'label' => $start->format($format)];
        }

        return $buckets;
    }

    private function weekly(Carbon $today, int $weeks): array
    {
        $buckets = [];

        for ($i = $weeks - 1; $i >= 0; $i--) {
            // The newest week ends at the end of today.
            $end = $today->copy()->addDay()->subDays($i * 7);

            $buckets[] = ['start' => $end->copy()->subDays(7), 'end' => $end, 'label' => 'W' . ($weeks - $i)];
        }

        return $buckets;
    }

    private function monthly(Carbon $today, int $months): array
    {
        $buckets = [];

        for ($i = $months - 1; $i >= 0; $i--) {
            $start = $today->copy()->startOfMonth()->subMonthsNoOverflow($i);

            $buckets[] = ['start' => $start, 'end' => $start->copy()->addMonthNoOverflow(), 'label' => $start->format('M y')];
        }

        return $buckets;
    }

    /**
     * How many of the stored (UTC) moments fall in each bucket.
     *
     * @param  \Illuminate\Support\Collection<int, mixed>  $moments
     * @param  array<int, array{start: Carbon, end: Carbon, label: string}>  $buckets
     * @return array<int, int>
     */
    private function countInBuckets($moments, array $buckets): array
    {
        $counts = array_fill(0, count($buckets), 0);

        foreach ($moments as $moment) {
            $at = Carbon::parse($moment)->setTimezone(self::TIMEZONE);

            foreach ($buckets as $index => $bucket) {
                if ($at->gte($bucket['start']) && $at->lt($bucket['end'])) {
                    $counts[$index]++;
                    break;
                }
            }
        }

        return $counts;
    }

    private function utc(Carbon $moment): Carbon
    {
        return $moment->copy()->setTimezone(config('app.timezone'));
    }
}