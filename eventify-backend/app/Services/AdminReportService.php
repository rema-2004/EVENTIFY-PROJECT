<?php

namespace App\Services;

use App\Models\AdminReport;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Builds the frozen numbers of an admin (platform) report.
 *
 * Rule: totals describe the platform NOW (all accounts, all events, current
 * statuses); the flow numbers (new accounts, registrations, the tables) are
 * filtered by the period, each by its own date. Dates are Asia/Amman.
 *
 * Registrations here use their real status (pending stays pending), so the
 * admin can see organizations that are slow to answer. Cancelled ones are
 * left out. Tables show at most ROW_LIMIT rows (the newest or the largest),
 * with the full count and a "truncated" flag.
 */
class AdminReportService
{
    public const TIMEZONE = 'Asia/Amman';
    public const ROW_LIMIT = 500;

    private const EVENT_TYPES = [
        Event::TYPE_EVENT,
        Event::TYPE_WORKSHOP,
        Event::TYPE_COMPETITION,
        Event::TYPE_COURSE,
    ];

    private int $rowLimit = self::ROW_LIMIT;

    public function withRowLimit(int $limit): static
    {
        $clone = clone $this;
        $clone->rowLimit = max(1, $limit);

        return $clone;
    }

    /**
     * Turns a period into fixed dates (Y-m-d, Asia/Amman). The week starts
     * on Sunday. Relative periods end today.
     *
     * @return array{type: string, start_date: string, end_date: string}
     */
    public function period(string $periodType, ?string $start = null, ?string $end = null): array
    {
        $now = Carbon::now(self::TIMEZONE);
        $today = $now->copy()->startOfDay();

        $from = match ($periodType) {
            AdminReport::PERIOD_TODAY => $today,
            AdminReport::PERIOD_THIS_WEEK => $now->copy()->startOfWeek(0),
            AdminReport::PERIOD_THIS_MONTH => $now->copy()->startOfMonth(),
            AdminReport::PERIOD_LAST_3_MONTHS => $today->copy()->subMonthsNoOverflow(3),
            AdminReport::PERIOD_THIS_YEAR => $now->copy()->startOfYear(),
            default => Carbon::parse($start, self::TIMEZONE)->startOfDay(),
        };

        $to = $periodType === AdminReport::PERIOD_CUSTOM
            ? Carbon::parse($end, self::TIMEZONE)
            : $today;

        return [
            'type' => $periodType,
            'start_date' => $from->toDateString(),
            'end_date' => $to->toDateString(),
        ];
    }

    /**
     * @param  array{type: string, start_date: string, end_date: string}  $period
     * @return array<string, mixed>
     */
    public function build(string $type, array $period): array
    {
        [$from, $to] = $this->bounds($period);

        $data = [
            'type' => $type,
            'period' => $period,
            'generated_at' => Carbon::now()->toIso8601String(),
        ];

        return $data + match ($type) {
            AdminReport::TYPE_USERS => $this->users($period, $from, $to),
            AdminReport::TYPE_EVENTS => $this->events($from, $to),
            AdminReport::TYPE_REGISTRATIONS => $this->registrations($from, $to),
            default => $this->organizations($from, $to),
        };
    }

    // -- Users ---------------------------------------------------------

    /**
     * Students and organizations (admin accounts are not counted, nor an
     * organization that never sent its verification request).
     * Organization "active" = approved.
     *
     * @return array<string, mixed>
     */
    private function users(array $period, Carbon $from, Carbon $to): array
    {
        $students = fn () => User::query()->where('role', User::ROLE_USER);
        $inPeriod = fn (Builder $query) => $query->whereBetween('created_at', [$from, $to]);

        $studentsTotal = $students()->count();
        $organizationsTotal = Organization::registrationCompleted()->count();

        $newStudents = $inPeriod($students());
        $newOrganizations = $inPeriod(Organization::registrationCompleted());
        $newStudentsCount = (clone $newStudents)->count();
        $newOrganizationsCount = (clone $newOrganizations)->count();

        [$granularity, $buckets] = $this->buckets($period);

        $series = [];
        foreach ($buckets as $bucket) {
            $series[] = $bucket + ['students' => 0, 'organizations' => 0, 'total' => 0];
        }

        foreach ((clone $newStudents)->pluck('created_at') as $date) {
            $this->addToBucket($series, $date, 'students');
        }
        foreach ((clone $newOrganizations)->pluck('created_at') as $date) {
            $this->addToBucket($series, $date, 'organizations');
        }

        $studentRows = (clone $newStudents)
            ->orderByDesc('created_at')->orderByDesc('id')->limit($this->rowLimit)
            ->get(['id', 'name', 'status', 'created_at'])
            ->map(fn (User $user) => $this->userRow($user->name, 'student', $user->status, $user->created_at));

        $organizationRows = (clone $newOrganizations)
            ->orderByDesc('created_at')->orderByDesc('id')->limit($this->rowLimit)
            ->get(['id', 'name', 'status', 'created_at'])
            ->map(fn (Organization $org) => $this->userRow($org->name, 'organization', $org->status, $org->created_at));

        $rows = $studentRows->concat($organizationRows)->sortByDesc('_at')->values();
        $total = $newStudentsCount + $newOrganizationsCount;

        return [
            'totals' => [
                'total_users' => $studentsTotal + $organizationsTotal,
                'students_count' => $studentsTotal,
                'organizations_count' => $organizationsTotal,
                'new_users' => $total,
                'active_users' => $students()->where('status', User::STATUS_ACTIVE)->count()
                    + Organization::registrationCompleted()->where('status', Organization::STATUS_APPROVED)->count(),
                'suspended_users' => $students()->where('status', User::STATUS_SUSPENDED)->count()
                    + Organization::registrationCompleted()->where('status', Organization::STATUS_SUSPENDED)->count(),
                'banned_users' => $students()->where('status', User::STATUS_BANNED)->count(),
            ],
            'granularity' => $granularity,
            'series' => $series,
            'table' => $this->table($rows->map(fn (array $row) => Arr::except($row, '_at')), $total),
        ];
    }

    /**
     * @return array{name: string, role: string, status: string, joined_at: string, _at: int}
     */
    private function userRow(string $name, string $role, string $status, Carbon $createdAt): array
    {
        return [
            'name' => $name,
            'role' => $role,
            'status' => $status,
            'joined_at' => $createdAt->toIso8601String(),
            '_at' => $createdAt->timestamp,
        ];
    }

    // -- Events --------------------------------------------------------

    /**
     * @return array<string, mixed>
     */
    private function events(Carbon $from, Carbon $to): array
    {
        $now = Carbon::now();

        $totalEvents = Event::count();
        $active = Event::published()
            ->where(fn ($q) => $q->whereNull('end_date')->orWhere('end_date', '>=', $now))
            ->count();

        $byStatus = $this->registrationStatusCounts($from, $to);
        $registrations = array_sum($byStatus);
        $accepted = $byStatus[EventRegistration::STATUS_CONFIRMED] ?? 0;

        $typeCounts = Event::query()->selectRaw('type, COUNT(*) as total')->groupBy('type')->pluck('total', 'type');
        $byType = [];
        foreach (self::EVENT_TYPES as $eventType) {
            $count = (int) ($typeCounts[$eventType] ?? 0);
            $byType[] = ['type' => $eventType, 'count' => $count, 'percent' => $this->percent($count, $totalEvents)];
        }

        $applicants = $this->registrationsQuery($from, $to)
            ->selectRaw(
                'event_registrations.event_id as event_id, COUNT(*) as total, SUM(CASE WHEN event_registrations.status = ? THEN 1 ELSE 0 END) as accepted',
                [EventRegistration::STATUS_CONFIRMED]
            )
            ->groupBy('event_registrations.event_id')
            ->get()
            ->keyBy('event_id');

        $rows = Event::with('organization:id,name')
            ->get(['id', 'organization_id', 'slug', 'title', 'type', 'status'])
            ->map(fn (Event $event) => [
                'event' => ['slug' => $event->slug, 'title' => $event->title, 'type' => $event->type, 'status' => $event->status],
                'organization' => $event->organization?->name,
                'applicants' => (int) ($applicants[$event->id]->total ?? 0),
                'accepted' => (int) ($applicants[$event->id]->accepted ?? 0),
            ])
            ->sort(fn (array $a, array $b) => [$b['applicants'], $a['event']['title']] <=> [$a['applicants'], $b['event']['title']])
            ->values();

        return [
            'totals' => [
                'total_events' => $totalEvents,
                'active_events' => $active,
                'registrations' => $registrations,
                'acceptance_rate' => $this->percent($accepted, $registrations),
            ],
            'by_type' => $byType,
            'table' => $this->table($rows, $rows->count()),
        ];
    }

    // -- Registrations -------------------------------------------------

    /**
     * @return array<string, mixed>
     */
    private function registrations(Carbon $from, Carbon $to): array
    {
        $byStatus = $this->registrationStatusCounts($from, $to);

        $rows = $this->registrationsQuery($from, $to)
            ->join('organizations', 'organizations.id', '=', 'events.organization_id')
            ->select(
                'events.slug as event_slug',
                'events.title as event_title',
                'events.type as event_type',
                'organizations.name as organization_name',
                'event_registrations.status as registration_status',
                'event_registrations.registered_at'
            )
            ->orderByDesc('event_registrations.registered_at')
            ->orderByDesc('event_registrations.id')
            ->limit($this->rowLimit)
            ->get()
            ->map(fn ($row) => [
                'event' => ['slug' => $row->event_slug, 'title' => $row->event_title, 'type' => $row->event_type],
                'organization' => $row->organization_name,
                'status' => $row->registration_status,
                'applied_at' => $row->registered_at->toIso8601String(),
            ]);

        $total = array_sum($byStatus);

        return [
            'totals' => [
                'total' => $total,
                'accepted' => $byStatus[EventRegistration::STATUS_CONFIRMED] ?? 0,
                'pending' => $byStatus[EventRegistration::STATUS_PENDING] ?? 0,
                'rejected' => $byStatus[EventRegistration::STATUS_REJECTED] ?? 0,
            ],
            'table' => $this->table($rows, $total),
        ];
    }

    // -- Organizations -------------------------------------------------

    /**
     * "Verified" = approved. "Waiting" = pending AND the verification
     * request was sent. Published = published or completed events.
     *
     * @return array<string, mixed>
     */
    private function organizations(Carbon $from, Carbon $to): array
    {
        $published = Event::query()
            ->whereIn('status', [Event::STATUS_PUBLISHED, Event::STATUS_COMPLETED])
            ->selectRaw('organization_id, COUNT(*) as total')
            ->groupBy('organization_id')
            ->pluck('total', 'organization_id');

        $rows = Organization::registrationCompleted()
            ->get(['id', 'name', 'type', 'status'])
            ->map(fn (Organization $org) => [
                'name' => $org->name,
                'type' => $org->type,
                'status' => $org->status,
                'verified' => $org->status === Organization::STATUS_APPROVED,
                'published_events' => (int) ($published[$org->id] ?? 0),
            ])
            ->sort(fn (array $a, array $b) => [$b['published_events'], $a['name']] <=> [$a['published_events'], $b['name']])
            ->values();

        return [
            'totals' => [
                'total_organizations' => $rows->count(),
                'verified' => Organization::registrationCompleted()->where('status', Organization::STATUS_APPROVED)->count(),
                'awaiting_verification' => Organization::registrationCompleted()
                    ->where('status', Organization::STATUS_PENDING)
                    ->count(),
                'published_opportunities' => (int) $published->sum(),
                'new_organizations' => Organization::registrationCompleted()->whereBetween('created_at', [$from, $to])->count(),
            ],
            'top_organizations' => $rows
                ->filter(fn (array $row) => $row['published_events'] > 0)
                ->take(3)
                ->map(fn (array $row) => ['name' => $row['name'], 'published_events' => $row['published_events']])
                ->values()
                ->all(),
            'table' => $this->table($rows, $rows->count()),
        ];
    }

    // -- Helpers -------------------------------------------------------

    /**
     * Registrations of the period on events that still exist (cancelled
     * ones left out).
     */
    private function registrationsQuery(Carbon $from, Carbon $to): Builder
    {
        return EventRegistration::query()
            ->join('events', 'events.id', '=', 'event_registrations.event_id')
            ->whereNull('events.deleted_at')
            ->where('event_registrations.status', '!=', EventRegistration::STATUS_CANCELLED)
            ->whereBetween('event_registrations.registered_at', [$from, $to]);
    }

    /**
     * @return array<string, int>
     */
    private function registrationStatusCounts(Carbon $from, Carbon $to): array
    {
        return $this->registrationsQuery($from, $to)
            ->selectRaw('event_registrations.status as status, COUNT(*) as total')
            ->groupBy('event_registrations.status')
            ->pluck('total', 'status')
            ->map(fn ($count) => (int) $count)
            ->all();
    }

    /**
     * A table with the row limit applied.
     *
     * @param  Collection<int, mixed>  $rows
     * @return array{rows: array<int, mixed>, total: int, truncated: bool}
     */
    private function table(Collection $rows, int $total): array
    {
        return [
            'rows' => $rows->take($this->rowLimit)->values()->all(),
            'total' => $total,
            'truncated' => $total > $this->rowLimit,
        ];
    }

    /**
     * The chart buckets by the length of the period: 7 days or less = a
     * bar per day, up to 31 days = a bar per week (1W, 2W...), longer = a
     * bar per month.
     *
     * @param  array{type: string, start_date: string, end_date: string}  $period
     * @return array{0: string, 1: array<int, array{label: string, start_date: string, end_date: string}>}
     */
    private function buckets(array $period): array
    {
        $start = Carbon::parse($period['start_date'], self::TIMEZONE)->startOfDay();
        $end = Carbon::parse($period['end_date'], self::TIMEZONE)->startOfDay();
        $days = (int) abs($start->diffInDays($end)) + 1;

        $buckets = [];

        if ($days <= 7) {
            for ($day = $start->copy(); $day->lte($end); $day->addDay()) {
                $buckets[] = ['label' => $day->toDateString(), 'start_date' => $day->toDateString(), 'end_date' => $day->toDateString()];
            }

            return ['day', $buckets];
        }

        if ($days <= 31) {
            $number = 1;
            for ($weekStart = $start->copy(); $weekStart->lte($end); $weekStart->addDays(7)) {
                $weekEnd = $weekStart->copy()->addDays(6)->min($end);
                $buckets[] = ['label' => $number . 'W', 'start_date' => $weekStart->toDateString(), 'end_date' => $weekEnd->toDateString()];
                $number++;
            }

            return ['week', $buckets];
        }

        for ($monthStart = $start->copy(); $monthStart->lte($end); $monthStart = $monthStart->copy()->startOfMonth()->addMonthNoOverflow()) {
            $monthEnd = $monthStart->copy()->endOfMonth()->startOfDay()->min($end);
            $buckets[] = ['label' => $monthStart->format('Y-m'), 'start_date' => $monthStart->toDateString(), 'end_date' => $monthEnd->toDateString()];
        }

        return ['month', $buckets];
    }

    /**
     * @param  array<int, array<string, mixed>>  $series
     */
    private function addToBucket(array &$series, Carbon|string $createdAt, string $key): void
    {
        $date = Carbon::parse($createdAt, config('app.timezone'))->setTimezone(self::TIMEZONE)->toDateString();

        foreach ($series as $index => $bucket) {
            if ($date >= $bucket['start_date'] && $date <= $bucket['end_date']) {
                $series[$index][$key]++;
                $series[$index]['total']++;

                return;
            }
        }
    }

    private function percent(int|float $part, int|float $whole): float
    {
        return $whole > 0 ? round($part / $whole * 100, 1) : 0.0;
    }

    /**
     * The period as UTC instants (what the database stores), from the
     * start of the first day to the end of the last day in Asia/Amman.
     *
     * @param  array{type: string, start_date: string, end_date: string}  $period
     * @return array{0: Carbon, 1: Carbon}
     */
    private function bounds(array $period): array
    {
        $zone = config('app.timezone');

        return [
            Carbon::parse($period['start_date'], self::TIMEZONE)->startOfDay()->setTimezone($zone),
            Carbon::parse($period['end_date'], self::TIMEZONE)->endOfDay()->setTimezone($zone),
        ];
    }
}