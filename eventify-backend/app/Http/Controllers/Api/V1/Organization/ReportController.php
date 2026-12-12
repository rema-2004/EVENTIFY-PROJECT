<?php

namespace App\Http\Controllers\Api\V1\Organization;

use App\Http\Controllers\Controller;
use App\Http\Requests\Organization\StoreReportRequest;
use App\Http\Requests\Organization\UpdateReportRequest;
use App\Http\Resources\ReportDetailResource;
use App\Http\Resources\ReportResource;
use App\Models\AuditLog;
use App\Models\Event;
use App\Models\Report;
use App\Services\ReportService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;

class ReportController extends Controller
{
    use ApiResponse;

    private const DEFAULT_PER_PAGE = 6;
    private const MAX_PER_PAGE = 50;

    /**
     * GET /api/v1/org/reports
     * Optional query: search, type, event (slug), sort=newest|oldest|name,
     * page, per_page (default 6). meta.summary has the 4 cards.
     */
    public function index(Request $request): JsonResponse
    {
        $organization = Auth::guard('organization')->user();

        $query = Report::where('organization_id', $organization->id)
            ->with('event:id,slug,title');

        $search = $request->query('search');
        if (is_string($search) && trim($search) !== '') {
            $like = '%' . addcslashes(trim($search), '%_\\') . '%';

            // The report name or the title of its event.
            $query->where(fn ($q) => $q->where('name', 'like', $like)
                ->orWhereHas('event', fn ($e) => $e->where('title', 'like', $like)));
        }

        $type = $request->query('type');
        if (is_string($type) && in_array($type, Report::TYPES, true)) {
            $query->where('type', $type);
        }

        $slug = $request->query('event');
        if (is_string($slug) && $slug !== '') {
            $event = Event::where('organization_id', $organization->id)->where('slug', $slug)->first();
            $query->where('event_id', $event?->id ?? 0);
        }

        match ($request->query('sort')) {
            'oldest' => $query->orderBy('created_at')->orderBy('id'),
            'name' => $query->orderBy('name')->orderBy('id'),
            default => $query->orderByDesc('created_at')->orderByDesc('id'),
        };

        $perPage = min(max((int) $request->query('per_page', self::DEFAULT_PER_PAGE), 1), self::MAX_PER_PAGE);

        $reports = $query->paginate($perPage);
        $reports->through(fn (Report $report) => new ReportResource($report));

        $payload = $this->successWithPagination($reports, 'Reports retrieved')->getData(true);
        $payload['meta']['summary'] = $this->summary($organization->id);

        return response()->json($payload);
    }

    /**
     * GET /api/v1/org/reports/options
     * What the "create report" form needs: the events a report can be made
     * for (published and completed ones) and the allowed values.
     */
    public function options(): JsonResponse
    {
        $organization = Auth::guard('organization')->user();

        $events = Event::where('organization_id', $organization->id)
            ->whereIn('status', [Event::STATUS_PUBLISHED, Event::STATUS_COMPLETED])
            ->orderBy('title')
            ->get(['id', 'slug', 'title', 'type'])
            ->map(fn (Event $event) => ['slug' => $event->slug, 'title' => $event->title, 'type' => $event->type])
            ->all();

        return $this->success([
            'events' => $events,
            'types' => Report::TYPES,
            'period_types' => Report::PERIOD_TYPES,
            'formats' => Report::FORMATS,
        ], 'Report options retrieved');
    }

    /**
     * POST /api/v1/org/reports
     * Works out the numbers now and keeps them (they never change later).
     */
    public function store(StoreReportRequest $request, ReportService $service): JsonResponse
    {
        /** @var \App\Models\Organization $organization */
        $organization = Auth::guard('organization')->user();
        $data = $request->validated();

        $event = null;
        if ($data['type'] !== Report::TYPE_COMPREHENSIVE && filled($data['event'] ?? null)) {
            $event = Event::where('organization_id', $organization->id)->where('slug', $data['event'])->first();

            if ($event && ! in_array($event->status, [Event::STATUS_PUBLISHED, Event::STATUS_COMPLETED], true)) {
                return $this->error('Only published or completed events can have a report.', 422);
            }
        }

        $custom = $data['period_type'] === Report::PERIOD_CUSTOM;
        $period = $service->period(
            $data['period_type'],
            $custom ? $data['start_date'] : null,
            $custom ? $data['end_date'] : null,
        );

        $report = Report::create([
            'organization_id' => $organization->id,
            'name' => trim($data['name']),
            'type' => $data['type'],
            'event_id' => $event?->id,
            'period_type' => $data['period_type'],
            'start_date' => $period['start_date'],
            'end_date' => $period['end_date'],
            'format' => $data['format'],
            
            'data' => $service->build($organization, $data['type'], $event, $period),
            'generated_at' => now(),
        ]);

        $report->load('event:id,slug,title');

        AuditLog::record(
            type: AuditLog::TYPE_CREATE,
            action: 'Generated Report',
            location: AuditLog::LOCATION_REPORTS,
            actor: $organization,
            target: $report,
            details: "Generated a {$report->type} report.",
        );

        return $this->success(new ReportDetailResource($report), 'Report generated successfully', 201);
    }

    /**
     * GET /api/v1/org/reports/{report}
     * The preview: the saved numbers, exactly as they were generated.
     */
    public function show(Report $report): JsonResponse
    {
        if ($forbidden = $this->ensureOwns($report)) {
            return $forbidden;
        }

        $report->load('event:id,slug,title');

        return $this->success(new ReportDetailResource($report), 'Report retrieved');
    }

    /**
     * PATCH /api/v1/org/reports/{report}  (rename only)
     */
    public function update(UpdateReportRequest $request, Report $report): JsonResponse
    {
        if ($forbidden = $this->ensureOwns($report)) {
            return $forbidden;
        }

        $oldName = $report->name;

        $report->update(['name' => trim($request->validated('name'))]);
        $report->load('event:id,slug,title');

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: 'Renamed Report',
            location: AuditLog::LOCATION_REPORTS,
            actor: Auth::guard('organization')->user(),
            target: $report,
            details: "Renamed a report from \"{$oldName}\".",
        );

        return $this->success(new ReportResource($report), 'Report renamed successfully');
    }

    /**
     * DELETE /api/v1/org/reports/{report}
     */
    public function destroy(Report $report): JsonResponse
    {
        if ($forbidden = $this->ensureOwns($report)) {
            return $forbidden;
        }

        AuditLog::record(
            type: AuditLog::TYPE_DELETE,
            action: 'Deleted Report',
            location: AuditLog::LOCATION_REPORTS,
            actor: Auth::guard('organization')->user(),
            target: $report,
            details: 'Deleted an organization report.',
        );

        $report->delete();

        return $this->success(null, 'Report deleted successfully');
    }

    /**
     * The 4 cards above the list (not affected by the filters).
     *
     * @return array<string, mixed>
     */
    private function summary(int $organizationId): array
    {
        $monthStart = Carbon::now(ReportService::TIMEZONE)->startOfMonth()->setTimezone(config('app.timezone'));

        $mostUsed = Report::where('organization_id', $organizationId)
            ->selectRaw('type, COUNT(*) as total')
            ->groupBy('type')
            ->orderByDesc('total')
            ->orderBy('type')
            ->first();

        $last = Report::where('organization_id', $organizationId)
            ->orderByDesc('generated_at')
            ->first(['generated_at']);

        return [
            'total_reports' => Report::where('organization_id', $organizationId)->count(),
            'last_report_at' => $last?->generated_at?->toIso8601String(),
            'reports_this_month' => Report::where('organization_id', $organizationId)
                ->where('created_at', '>=', $monthStart)
                ->count(),
            // Events that have a report of their own, out of all the organization's events.
            'events_with_reports' => [
                'count' => (int) Report::where('organization_id', $organizationId)
                    ->whereNotNull('event_id')
                    ->whereHas('event')
                    ->distinct()
                    ->count('event_id'),
                'total' => Event::where('organization_id', $organizationId)->count(),
            ],
            'most_used_type' => $mostUsed
                ? ['type' => $mostUsed->type, 'count' => (int) $mostUsed->total]
                : null,
        ];
    }

    private function ensureOwns(Report $report): ?JsonResponse
    {
        $organization = Auth::guard('organization')->user();

        if ($report->organization_id !== $organization->id) {
            return $this->error('Forbidden. This report does not belong to your organization.', 403);
        }

        return null;
    }
}