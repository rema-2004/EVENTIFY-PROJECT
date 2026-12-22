<?php

namespace App\Http\Controllers\Api\V1\Organization;

use App\Http\Controllers\Controller;
use App\Http\Resources\EventResource;
use App\Models\AuditLog;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Team;
use App\Traits\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;

class DashboardController extends Controller
{
    use ApiResponse;

    private const CATEGORIES = [
        'event' => 'Event',
        'workshop' => 'Workshop',
        'competition' => 'Competition',
        'course' => 'Course',
    ];

    private const MY_EVENTS_LIMIT = 10;
    private const PERFORMANCE_LIMIT = 6;
    private const UPCOMING_LIMIT = 5;
    private const TOP_EVENTS_LIMIT = 3;
    private const RECENT_APPLICANTS_LIMIT = 5;
    private const RECENT_ACTIVITY_LIMIT = 5;

    private const ACTIVITY = [
        'Registered for Event' => ['applicant', 'person_add'],
        'Approved Applicant' => ['approval', 'check_circle'],
        'Rejected Applicant' => ['rejection', 'cancel'],
        'Submitted Team' => ['applicant', 'groups'],
        'Approved Team' => ['approval', 'check_circle'],
        'Rejected Team' => ['rejection', 'cancel'],
        'Approved Event' => ['publish', 'campaign'],
        'Rejected Event' => ['rejection', 'cancel'],
    ];

    private const RANGES = ['7d', '30d', '3m', '6m', '1y'];
    private const DEFAULT_RANGE = '30d';

    private const EM_DASH = "\u{2014}";
    private const EN_DASH = "\u{2013}";

    public function index(Request $request): JsonResponse
    {
        $organization = Auth::guard('organization')->user();
        $range = $this->range($request);

        $rows = Event::where('organization_id', $organization->id)
            ->latest()
            ->get()
            ->map(fn (Event $event) => [
                'event' => $event,
                'status' => $this->dashboardStatus($event),
            ])
            ->filter(fn (array $row) => $row['status'] !== null)
            ->values();

        $eventIds = $rows->pluck('event.id')->all();
        $allEventIds = Event::where('organization_id', $organization->id)->pluck('id')->all();
        $registrations = $this->registrationCounts($eventIds);

        $rangeBuckets = $this->buckets($range);
        $timeline = $this->timeline($eventIds, $rangeBuckets);

        $applicants = $this->seriesCounts($timeline, $rangeBuckets);
        $trend = $this->seriesCounts($timeline, $this->buckets('30d'));

        return $this->success([
            'kpis' => $this->kpis($rows, $registrations, $timeline),
            'applicantsSeries' => [
                'labels' => $applicants['labels'],
                'total' => $applicants['total'],
                'approved' => $applicants['approved'],
                'pending' => $applicants['pending'],
            ],
            'applicationStatus' => $this->applicationStatus($rows, $registrations),
            'categories' => $this->categories($rows),
            'registrationTrend' => [
                'labels' => $trend['labels'],
                'daily' => $trend['total'],
                'approved' => $trend['approved'],
                'pending' => $trend['pending'],
            ],
            'eventPerformance' => $this->eventPerformance($rows, $registrations),
            'myEvents' => $this->myEvents($rows, $registrations),
            'upcomingEvents' => $this->upcomingEvents($rows, $registrations),
            'topEvents' => $this->topEvents($rows, $registrations),
            'recentApplicants' => $this->recentApplicants($rows, $eventIds),
            'recentActivity' => $this->recentActivity($allEventIds),
        ], 'Dashboard retrieved');
    }

    private function applicationStatus(Collection $rows, array $registrations): array
    {
        $status = ['approved' => 0, 'pending' => 0, 'rejected' => 0];

        foreach ($rows as $row) {
            $counts = $this->countsFor($row['event']->id, $registrations);

            $status['approved'] += $counts['approved'];
            $status['pending'] += $counts['pending'];
            $status['rejected'] += $counts['rejected'];
        }

        return $status;
    }

    private function categories(Collection $rows): array
    {
        $result = [];

        foreach (self::CATEGORIES as $type => $name) {
            $result[] = [
                'name' => $name,
                'count' => $rows->filter(fn (array $row) => $row['event']->type === $type)->count(),
            ];
        }

        return $result;
    }

    private function eventPerformance(Collection $rows, array $registrations): array
    {
        return $rows
            ->filter(fn (array $row) => in_array($row['status'], ['live', 'upcoming', 'ended'], true))
            ->map(function (array $row) use ($registrations) {
                $counts = $this->countsFor($row['event']->id, $registrations);

                return [
                    'name' => $row['event']->title,
                    'applicants' => $counts['applicants'],
                    'approved' => $counts['approved'],
                    'pending' => $counts['pending'],
                ];
            })
            ->sortByDesc('applicants')
            ->take(self::PERFORMANCE_LIMIT)
            ->values()
            ->all();
    }

    private function myEvents(Collection $rows, array $registrations): array
    {
        return $rows
            ->take(self::MY_EVENTS_LIMIT)
            ->map(function (array $row) use ($registrations) {
                /** @var Event $event */
                $event = $row['event'];
                $counts = $this->countsFor($event->id, $registrations);

                return [
                    'id' => $event->slug,
                    'name' => $event->title,
                    'category' => self::CATEGORIES[$event->type] ?? ucfirst($event->type),
                    'image' => (new EventResource($event))->resolve()['cover_image'],
                    'status' => $row['status'],
                    'date' => $this->formatDateRange($event->start_date, $event->end_date),
                    'applicants' => $counts['applicants'],
                    'approved' => $counts['approved'],
                    'pending' => $counts['pending'],
                    'rating' => null,
                ];
            })
            ->values()
            ->all();
    }

    private function upcomingEvents(Collection $rows, array $registrations): array
    {
        $now = now();

        return $rows
            ->filter(function (array $row) use ($now) {
                /** @var Event $event */
                $event = $row['event'];

                return in_array($row['status'], ['live', 'upcoming', 'pending'], true)
                    && $event->start_date !== null
                    && ($event->end_date === null || $event->end_date->greaterThanOrEqualTo($now));
            })
            ->sortBy(fn (array $row) => $row['event']->start_date)
            ->take(self::UPCOMING_LIMIT)
            ->map(function (array $row) use ($registrations) {
                /** @var Event $event */
                $event = $row['event'];
                $counts = $this->countsFor($event->id, $registrations);

                return [
                    'name' => $event->title,
                    'image' => (new EventResource($event))->resolve()['cover_image'],
                    'date' => $event->start_date->format('M j, Y'),
                    'time' => $event->start_date->format('H:i'),
                    'location' => $event->location ?? self::EM_DASH,
                    'applicants' => $counts['applicants'],
                    'deadline' => $event->registration_deadline?->format('M j, Y') ?? self::EM_DASH,
                    'status' => $row['status'],
                ];
            })
            ->values()
            ->all();
    }

    private function topEvents(Collection $rows, array $registrations): array
    {
        $ranked = $rows
            ->filter(fn (array $row) => in_array($row['status'], ['live', 'upcoming', 'ended'], true))
            ->map(fn (array $row) => [
                'event' => $row['event'],
                'applicants' => $this->countsFor($row['event']->id, $registrations)['applicants'],
            ])
            ->filter(fn (array $item) => $item['applicants'] > 0)
            ->sortByDesc('applicants')
            ->take(self::TOP_EVENTS_LIMIT)
            ->values();

        $max = $ranked->max('applicants');

        return $ranked
            ->map(fn (array $item, int $index) => [
                'rank' => $index + 1,
                'name' => $item['event']->title,
                'image' => (new EventResource($item['event']))->resolve()['cover_image'],
                'applicants' => $item['applicants'],
                'rating' => null,
                'score' => (int) round($item['applicants'] / $max * 100),
            ])
            ->all();
    }

    private function recentApplicants(Collection $rows, array $eventIds): array
    {
        if ($eventIds === []) {
            return [];
        }

        $titles = $rows->mapWithKeys(fn (array $row) => [$row['event']->id => $row['event']->title]);

        $query = $this->countableRegistrations(
            EventRegistration::whereIn('event_id', $eventIds)
        )->where('status', '!=', EventRegistration::STATUS_CANCELLED);

        return $query
            ->with('user:id,name')
            ->orderByDesc('registered_at')
            ->orderByDesc('id')
            ->limit(self::RECENT_APPLICANTS_LIMIT)
            ->get()
            ->map(fn (EventRegistration $registration) => [
                'name' => $registration->user?->name ?? self::EM_DASH,
                'event' => $titles[$registration->event_id] ?? self::EM_DASH,
                'applied' => $registration->registered_at?->diffForHumans() ?? self::EM_DASH,
                'status' => $registration->status === EventRegistration::STATUS_CONFIRMED
                    ? 'approved'
                    : $registration->status,
            ])
            ->all();
    }

    private function recentActivity(array $eventIds): array
    {
        if ($eventIds === []) {
            return [];
        }

        return AuditLog::where('target_type', (new Event())->getMorphClass())
            ->whereIn('target_id', $eventIds)
            ->whereIn('action', array_keys(self::ACTIVITY))
            ->where('status', AuditLog::STATUS_SUCCESS)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(self::RECENT_ACTIVITY_LIMIT)
            ->get()
            ->map(function (AuditLog $log) {
                [$type, $icon] = self::ACTIVITY[$log->action];

                return [
                    'type' => $type,
                    'icon' => $icon,
                    'text' => $this->activityText($log->action, $log->actor_name, $log->target_label ?? 'an event', $log->metadata['team_name'] ?? null),
                    'time' => $log->created_at->diffForHumans(),
                ];
            })
            ->all();
    }

    private function activityText(string $action, ?string $actor, string $event, ?string $team = null): string
    {
        return match ($action) {
            'Registered for Event' => ($actor ?? 'A student') . ' applied to ' . $event,
            'Approved Applicant' => 'An application to ' . $event . ' was approved',
            'Rejected Applicant' => 'An application to ' . $event . ' was rejected',
            'Submitted Team' => $team !== null
                ? 'The team "' . $team . '" was submitted to ' . $event
                : 'A team was submitted to ' . $event,
            'Approved Team' => $team !== null
                ? 'The team "' . $team . '" was approved in ' . $event
                : 'A team in ' . $event . ' was approved',
            'Rejected Team' => $team !== null
                ? 'The team "' . $team . '" was rejected in ' . $event
                : 'A team in ' . $event . ' was rejected',
            'Approved Event' => $event . ' was approved and published',
            default => $event . ' was rejected by the admin',
        };
    }

    private function kpis(Collection $rows, array $registrations, Collection $timeline): array
    {
        $now = now();
        $days30 = $now->copy()->subDays(30);
        $days60 = $now->copy()->subDays(60);
        $days7 = $now->copy()->subDays(7);
        $days14 = $now->copy()->subDays(14);

        $status = $this->applicationStatus($rows, $registrations);
        $live = $rows->filter(fn (array $row) => $row['status'] === 'live')->count();

        return [
            [
                'icon' => 'event_available',
                'label' => 'Active Events',
                'value' => (string) $live,
                'trend' => $this->percentChange(
                    $this->eventsActiveBetween($rows, $days30, $now),
                    $this->eventsActiveBetween($rows, $days60, $days30)
                ),
                'trendLabel' => 'vs. last month',
            ],
            [
                'icon' => 'group',
                'label' => 'Total Applicants',
                'value' => (string) ($status['approved'] + $status['pending'] + $status['rejected']),
                'trend' => $this->percentChange(
                    $this->registrationsBetween($timeline, $days30, $now),
                    $this->registrationsBetween($timeline, $days60, $days30)
                ),
                'trendLabel' => 'vs. last month',
            ],
            [
                'icon' => 'pending_actions',
                'label' => 'Pending Review',
                'value' => (string) $status['pending'],
                'trend' => $this->percentChange(
                    $this->registrationsBetween($timeline, $days7, $now, EventRegistration::STATUS_PENDING),
                    $this->registrationsBetween($timeline, $days14, $days7, EventRegistration::STATUS_PENDING)
                ),
                'trendLabel' => 'vs. last week',
            ],
            [
                'icon' => 'star',
                'label' => 'Average Rating',
                'value' => self::EM_DASH,
                'trend' => 0,
                'trendLabel' => 'vs. last month',
                'suffix' => true,
            ],
        ];
    }

    private function seriesCounts(Collection $timeline, array $buckets): array
    {
        $labels = [];
        $total = [];
        $approved = [];
        $pending = [];

        foreach ($buckets as $bucket) {
            $inBucket = $timeline->filter(
                fn (array $item) => $item['at']->gte($bucket['start']) && $item['at']->lt($bucket['end'])
            );

            $labels[] = $bucket['label'];
            $total[] = $inBucket->count();
            $approved[] = $inBucket->where('status', EventRegistration::STATUS_CONFIRMED)->count();
            $pending[] = $inBucket->where('status', EventRegistration::STATUS_PENDING)->count();
        }

        return [
            'labels' => $labels,
            'total' => $total,
            'approved' => $approved,
            'pending' => $pending,
        ];
    }

    // -- Helpers ----------------------------------------------------

    /**
     * Pending registrations only count when they are individual (team_id
     * null) or belong to a submitted team. Members of a draft team and
     * pending join requests have not reached the organization yet.
     */
    private function countableRegistrations(Builder $query): Builder
    {
        return $query->where(function (Builder $q) {
            $q->where('status', '!=', EventRegistration::STATUS_PENDING)
                ->orWhereNull('team_id')
                ->orWhereHas('team', fn ($team) => $team->where('submission_status', Team::SUBMISSION_SUBMITTED));
        });
    }

    private function dashboardStatus(Event $event): ?string
    {
        return match ($event->status) {
            Event::STATUS_PUBLISHED => $event->displayStatus(),
            Event::STATUS_PENDING_REVIEW => 'pending',
            Event::STATUS_CANCELLED => 'cancelled',
            Event::STATUS_COMPLETED => 'ended',
            default => null,
        };
    }

    private function range(Request $request): string
    {
        $range = $request->query('range');

        return is_string($range) && in_array($range, self::RANGES, true)
            ? $range
            : self::DEFAULT_RANGE;
    }

    private function buckets(string $range): array
    {
        return match ($range) {
            '7d' => $this->dailyBuckets(7, 'D'),
            '3m' => $this->weeklyBuckets(13),
            '6m' => $this->monthlyBuckets(6),
            '1y' => $this->monthlyBuckets(12),
            default => $this->dailyBuckets(30, 'M j'),
        };
    }

    private function dailyBuckets(int $days, string $labelFormat): array
    {
        $buckets = [];

        for ($i = $days - 1; $i >= 0; $i--) {
            $start = now()->startOfDay()->subDays($i);

            $buckets[] = [
                'start' => $start,
                'end' => $start->copy()->addDay(),
                'label' => $start->format($labelFormat),
            ];
        }

        return $buckets;
    }

    private function weeklyBuckets(int $weeks): array
    {
        $buckets = [];

        for ($i = $weeks - 1; $i >= 0; $i--) {
            $end = now()->startOfDay()->addDay()->subDays($i * 7);

            $buckets[] = [
                'start' => $end->copy()->subDays(7),
                'end' => $end,
                'label' => 'W' . ($weeks - $i),
            ];
        }

        return $buckets;
    }

    private function monthlyBuckets(int $months): array
    {
        $buckets = [];

        for ($i = $months - 1; $i >= 0; $i--) {
            $start = now()->startOfMonth()->subMonthsNoOverflow($i);

            $buckets[] = [
                'start' => $start,
                'end' => $start->copy()->addMonthNoOverflow(),
                'label' => $start->format('M y'),
            ];
        }

        return $buckets;
    }

    private function timeline(array $eventIds, array $buckets): Collection
    {
        if ($eventIds === []) {
            return collect();
        }

        $from = now()->subDays(60)->startOfDay()->min($buckets[0]['start']);

        $query = $this->countableRegistrations(
            EventRegistration::whereIn('event_id', $eventIds)
        )->where('status', '!=', EventRegistration::STATUS_CANCELLED)
            ->where('registered_at', '>=', $from);

        return $query
            ->get(['registered_at', 'status'])
            ->map(fn (EventRegistration $registration) => [
                'at' => $registration->registered_at,
                'status' => $registration->status,
            ])
            ->values();
    }

    private function registrationsBetween(Collection $timeline, CarbonInterface $from, CarbonInterface $to, ?string $status = null): int
    {
        return $timeline->filter(
            fn (array $item) => $item['at']->gt($from)
                && $item['at']->lte($to)
                && ($status === null || $item['status'] === $status)
        )->count();
    }

    private function eventsActiveBetween(Collection $rows, CarbonInterface $from, CarbonInterface $to): int
    {
        return $rows->filter(function (array $row) use ($from, $to) {
            if (! in_array($row['status'], ['live', 'upcoming', 'ended'], true)) {
                return false;
            }

            /** @var Event $event */
            $event = $row['event'];

            if ($event->start_date === null) {
                return false;
            }

            $end = $event->end_date ?? $event->start_date;

            return $event->start_date->lte($to) && $end->gt($from);
        })->count();
    }

    private function percentChange(int $current, int $previous): float
    {
        if ($previous === 0) {
            return $current > 0 ? 100.0 : 0.0;
        }

        return round((($current - $previous) / $previous) * 100, 1);
    }

    private function registrationCounts(array $eventIds): array
    {
        if ($eventIds === []) {
            return [];
        }

        $byEvent = [];

        $this->countableRegistrations(
            EventRegistration::whereIn('event_id', $eventIds)
        )
            ->selectRaw('event_id, status, COUNT(*) as total')
            ->groupBy('event_id', 'status')
            ->get()
            ->each(function ($row) use (&$byEvent) {
                $byEvent[$row->event_id][$row->status] = (int) $row->total;
            });

        return $byEvent;
    }

    private function countsFor(int $eventId, array $registrations): array
    {
        $counts = $registrations[$eventId] ?? [];

        $approved = $counts[EventRegistration::STATUS_CONFIRMED] ?? 0;
        $pending = $counts[EventRegistration::STATUS_PENDING] ?? 0;
        $rejected = $counts[EventRegistration::STATUS_REJECTED] ?? 0;

        return [
            'applicants' => $approved + $pending + $rejected,
            'approved' => $approved,
            'pending' => $pending,
            'rejected' => $rejected,
        ];
    }

    private function formatDateRange(?Carbon $start, ?Carbon $end): string
    {
        if (! $start) {
            return self::EM_DASH;
        }

        if (! $end || $end->isSameDay($start)) {
            return $start->format('M j, Y');
        }

        $separator = ' ' . self::EN_DASH . ' ';

        if ($start->year === $end->year) {
            return $start->format('M j') . $separator . $end->format('M j, Y');
        }

        return $start->format('M j, Y') . $separator . $end->format('M j, Y');
    }
}