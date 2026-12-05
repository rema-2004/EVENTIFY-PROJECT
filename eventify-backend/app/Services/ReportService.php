<?php

namespace App\Services;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\EventShare;
use App\Models\EventView;
use App\Models\Organization;
use App\Models\Report;
use App\Models\SavedOpportunity;
use App\Support\ProfileOptions;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Builds the frozen numbers of an organization report.
 *
 * Definitions (agreed):
 * - Events included in "all events": published and completed only.
 * - Applicants = pending + accepted + rejected (cancelled are left out).
 * - Accepted = confirmed. Rejected = rejected, OR still pending when the
 *   event has already started (worked out here only, nothing is saved).
 * - The period filters every number by its own date: registered_at for
 *   registrations, viewed_on for views, created_at for shares and saves.
 * - Dates are Asia/Amman. Division by zero gives 0. Rates use 1 decimal.
 */
class ReportService
{
    public const TIMEZONE = 'Asia/Amman';

    private const COMPARED = ['views', 'saves', 'shares', 'applicants', 'accepted', 'conversion_rate', 'acceptance_rate'];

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
            Report::PERIOD_THIS_WEEK => $now->copy()->startOfWeek(Carbon::SUNDAY),
            Report::PERIOD_THIS_MONTH => $now->copy()->startOfMonth(),
            Report::PERIOD_LAST_3_MONTHS => $today->copy()->subMonthsNoOverflow(3),
            Report::PERIOD_THIS_YEAR => $now->copy()->startOfYear(),
            default => Carbon::parse($start, self::TIMEZONE)->startOfDay(),
        };

        $to = $periodType === Report::PERIOD_CUSTOM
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
    public function build(Organization $organization, string $type, ?Event $event, array $period): array
    {
        $now = Carbon::now();
        $events = $this->includedEvents($organization);
        [$from, $to] = $this->bounds($period);
        $metrics = $this->metrics($events, $period, $from, $to, $now);

        $selected = $type === Report::TYPE_COMPREHENSIVE ? null : $event;
        $rows = $this->rows($events, $metrics, $selected);

        $ids = $selected ? [$selected->id] : $events->pluck('id')->all();

        $data = [
            'type' => $type,
            'organization' => ['name' => $organization->name],
            'period' => $period,
            'event' => $selected ? $this->eventInfo($selected) : null,
            'generated_at' => $now->toIso8601String(),
        ];

        return $data + match ($type) {
            Report::TYPE_EVENT_PERFORMANCE => $this->performance($selected, $events, $metrics),
            Report::TYPE_REGISTRATIONS => $this->section($rows, ['applicants', 'accepted', 'pending', 'rejected']),
            Report::TYPE_ENGAGEMENT => $this->section($rows, ['views', 'saves', 'shares', 'applicants', 'conversion_rate', 'save_rate', 'share_rate']),
            Report::TYPE_PARTICIPANTS => ['events_count' => count($ids)] + $this->participants($ids, $from, $to),
            default => [
                'totals' => ['events_count' => count($rows)] + $this->totals($rows),
                'events' => $rows,
                'participants' => $this->participants($ids, $from, $to),
            ],
        };
    }

    // -- Report types -------------------------------------------------

    /**
     * One event against the average of the organization's included events,
     * with the % difference (whole number) and the rank (1 = best). "events"
     * lists every included event (for the comparison chart); the chosen one
     * has selected = true.
     *
     * @param  Collection<int, Event>  $events
     * @param  array<int, array<string, int|float>>  $metrics
     * @return array<string, mixed>
     */
    private function performance(?Event $event, Collection $events, array $metrics): array
    {
        $own = $event ? ($metrics[$event->id] ?? $this->emptyMetrics()) : $this->emptyMetrics();
        $outOf = $events->count();
        $comparison = [];

        foreach (self::COMPARED as $key) {
            $values = array_column($metrics, $key);
            $average = $values === [] ? 0.0 : array_sum($values) / count($values);
            $value = $own[$key];

            $comparison[$key] = [
                'value' => $value,
                'average' => round($average, 1),
                'difference_percent' => $average > 0 ? (int) round(($value - $average) / $average * 100) : 0,
                'rank' => count(array_filter($values, fn ($v) => $v > $value)) + 1,
                'out_of' => $outOf,
            ];
        }

        $list = $events
            ->map(fn (Event $e) => ['event' => $this->eventInfo($e)]
                + array_intersect_key($metrics[$e->id] ?? $this->emptyMetrics(), array_flip(['views', 'applicants', 'accepted', 'conversion_rate', 'acceptance_rate']))
                + ['selected' => $event !== null && $e->id === $event->id])
            ->values()
            ->all();

        return ['metrics' => $own, 'comparison' => $comparison, 'events' => $list];
    }

    /**
     * @param  array<int, array<string, mixed>>  $rows
     * @param  array<int, string>  $keys
     * @return array<string, mixed>
     */
    private function section(array $rows, array $keys): array
    {
        $events = array_map(
            fn (array $row) => ['event' => $row['event']] + array_intersect_key($row, array_flip($keys)),
            $rows
        );

        return [
            'events' => $events,
            'totals' => array_intersect_key($this->totals($rows), array_flip($keys)),
        ];
    }

    /**
     * Accepted participants only, by city and by major.
     *
     * @param  array<int, int>  $eventIds
     * @return array<string, mixed>
     */
    private function participants(array $eventIds, Carbon $from, Carbon $to): array
    {
        $cities = [];
        $majors = [];
        $total = 0;

        if ($eventIds !== []) {
            $rows = EventRegistration::query()
                ->join('users', 'users.id', '=', 'event_registrations.user_id')
                ->whereIn('event_registrations.event_id', $eventIds)
                ->where('event_registrations.status', EventRegistration::STATUS_CONFIRMED)
                ->whereBetween('event_registrations.registered_at', [$from, $to])
                ->selectRaw('users.city as city, users.major as major, COUNT(*) as total')
                ->groupBy('users.city', 'users.major')
                ->get();

            foreach ($rows as $row) {
                $count = (int) $row->total;
                $total += $count;
                $cities[$row->city ?? 'unspecified'] = ($cities[$row->city ?? 'unspecified'] ?? 0) + $count;
                $majors[$row->major ?? 'unspecified'] = ($majors[$row->major ?? 'unspecified'] ?? 0) + $count;
            }
        }

        return [
            'total' => $total,
            'by_city' => $this->distribution($cities, ProfileOptions::CITIES, $total),
            'by_major' => $this->distribution($majors, ProfileOptions::MAJORS, $total),
        ];
    }

    /**
     * @param  array<string, int>  $counts
     * @param  array<string, string>  $labels
     * @return array<int, array{key: string, label: string, count: int, percent: float}>
     */
    private function distribution(array $counts, array $labels, int $total): array
    {
        $items = [];

        foreach ($counts as $key => $count) {
            $items[] = [
                'key' => (string) $key,
                'label' => $key === 'unspecified' ? ProfileOptions::UNSPECIFIED : ($labels[$key] ?? (string) $key),
                'count' => $count,
                'percent' => $this->percent($count, $total),
            ];
        }

        usort($items, fn (array $a, array $b) => [$b['count'], $a['key']] <=> [$a['count'], $b['key']]);

        return $items;
    }

    // -- Numbers ------------------------------------------------------

    /**
     * Metrics of every included event, keyed by event id.
     *
     * @param  Collection<int, Event>  $events
     * @param  array{type: string, start_date: string, end_date: string}  $period
     * @return array<int, array<string, int|float>>
     */
    private function metrics(Collection $events, array $period, Carbon $from, Carbon $to, Carbon $now): array
    {
        $ids = $events->pluck('id')->all();

        if ($ids === []) {
            return [];
        }

        $byStatus = [];

        EventRegistration::whereIn('event_id', $ids)
            ->where('status', '!=', EventRegistration::STATUS_CANCELLED)
            ->whereBetween('registered_at', [$from, $to])
            ->selectRaw('event_id, status, COUNT(*) as total')
            ->groupBy('event_id', 'status')
            ->get()
            ->each(function ($row) use (&$byStatus) {
                $byStatus[$row->event_id][$row->status] = (int) $row->total;
            });

        $views = EventView::whereIn('event_id', $ids)
            ->whereBetween('viewed_on', [$period['start_date'], $period['end_date']])
            ->selectRaw('event_id, COUNT(*) as total')->groupBy('event_id')->pluck('total', 'event_id');

        $shares = EventShare::whereIn('event_id', $ids)
            ->whereBetween('created_at', [$from, $to])
            ->selectRaw('event_id, COUNT(*) as total')->groupBy('event_id')->pluck('total', 'event_id');

        $saves = SavedOpportunity::whereIn('event_id', $ids)
            ->whereBetween('created_at', [$from, $to])
            ->selectRaw('event_id, COUNT(*) as total')->groupBy('event_id')->pluck('total', 'event_id');

        $result = [];

        foreach ($events as $event) {
            $counts = $byStatus[$event->id] ?? [];
            $started = $event->start_date !== null && $event->start_date->lte($now);

            $accepted = $counts[EventRegistration::STATUS_CONFIRMED] ?? 0;
            $pendingNow = $counts[EventRegistration::STATUS_PENDING] ?? 0;
            $rejectedNow = $counts[EventRegistration::STATUS_REJECTED] ?? 0;

            // Still waiting when the event has started = rejected.
            $pending = $started ? 0 : $pendingNow;
            $rejected = $rejectedNow + ($started ? $pendingNow : 0);
            $applicants = $accepted + $pending + $rejected;
            $viewCount = (int) ($views[$event->id] ?? 0);
            $saveCount = (int) ($saves[$event->id] ?? 0);
            $shareCount = (int) ($shares[$event->id] ?? 0);

            $result[$event->id] = [
                'views' => $viewCount,
                'saves' => $saveCount,
                'shares' => $shareCount,
                'applicants' => $applicants,
                'accepted' => $accepted,
                'pending' => $pending,
                'rejected' => $rejected,
                'conversion_rate' => $this->percent($applicants, $viewCount),
                'acceptance_rate' => $this->percent($accepted, $applicants),
                'save_rate' => $this->percent($saveCount, $viewCount),
                'share_rate' => $this->percent($shareCount, $viewCount),
            ];
        }

        return $result;
    }

    /**
     * @return array<string, int|float>
     */
    private function emptyMetrics(): array
    {
        return [
            'views' => 0, 'saves' => 0, 'shares' => 0, 'applicants' => 0,
            'accepted' => 0, 'pending' => 0, 'rejected' => 0,
            'conversion_rate' => 0.0, 'acceptance_rate' => 0.0,
            'save_rate' => 0.0, 'share_rate' => 0.0,
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $rows
     * @return array<string, int|float>
     */
    private function totals(array $rows): array
    {
        $sum = fn (string $key) => (int) array_sum(array_column($rows, $key));

        $views = $sum('views');
        $saves = $sum('saves');
        $shares = $sum('shares');
        $applicants = $sum('applicants');
        $accepted = $sum('accepted');

        return [
            'views' => $views,
            'saves' => $saves,
            'shares' => $shares,
            'applicants' => $applicants,
            'accepted' => $accepted,
            'pending' => $sum('pending'),
            'rejected' => $sum('rejected'),
            'conversion_rate' => $this->percent($applicants, $views),
            'acceptance_rate' => $this->percent($accepted, $applicants),
            'save_rate' => $this->percent($saves, $views),
            'share_rate' => $this->percent($shares, $views),
        ];
    }

    private function percent(int|float $part, int|float $whole): float
    {
        return $whole > 0 ? round($part / $whole * 100, 1) : 0.0;
    }

    // -- Events -------------------------------------------------------

    /**
     * Published and completed events of the organization.
     *
     * @return Collection<int, Event>
     */
    private function includedEvents(Organization $organization): Collection
    {
        return Event::where('organization_id', $organization->id)
            ->whereIn('status', [Event::STATUS_PUBLISHED, Event::STATUS_COMPLETED])
            ->orderBy('title')
            ->orderBy('id')
            ->get();
    }

    /**
     * @param  Collection<int, Event>  $events
     * @param  array<int, array<string, int|float>>  $metrics
     * @return array<int, array<string, mixed>>
     */
    private function rows(Collection $events, array $metrics, ?Event $selected): array
    {
        return $events
            ->when($selected, fn (Collection $c) => $c->where('id', $selected->id))
            ->map(fn (Event $event) => ['event' => $this->eventInfo($event)] + ($metrics[$event->id] ?? $this->emptyMetrics()))
            ->values()
            ->all();
    }

    /**
     * @return array{slug: string, title: string, type: string}
     */
    private function eventInfo(Event $event): array
    {
        return ['slug' => $event->slug, 'title' => $event->title, 'type' => $event->type];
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