<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreAdminReportRequest;
use App\Http\Requests\Admin\UpdateAdminReportRequest;
use App\Http\Resources\AdminReportDetailResource;
use App\Http\Resources\AdminReportResource;
use App\Models\AdminReport;
use App\Models\AuditLog;
use App\Services\AdminReportService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;

class ReportManagementController extends Controller
{
    use ApiResponse;

    private const DEFAULT_PER_PAGE = 6;
    private const MAX_PER_PAGE = 50;

    /**
     * GET /api/v1/admin/reports
     * Optional query: search (name), type, sort=date|name|type,
     * direction=asc|desc, page, per_page (default 6). meta.summary has the
     * 2 cards. Reports are shared between all admins.
     */
    public function index(Request $request): JsonResponse
    {
        $query = AdminReport::query();

        $search = $request->query('search');
        if (is_string($search) && trim($search) !== '') {
            $query->where('name', 'like', '%' . addcslashes(trim($search), '%_\\') . '%');
        }

        $type = $request->query('type');
        if (is_string($type) && in_array($type, AdminReport::TYPES, true)) {
            $query->where('type', $type);
        }

        $sort = in_array($request->query('sort'), ['date', 'name', 'type'], true) ? $request->query('sort') : 'date';
        $direction = in_array($request->query('direction'), ['asc', 'desc'], true)
            ? $request->query('direction')
            : ($sort === 'date' ? 'desc' : 'asc');

        match ($sort) {
            'name' => $query->orderBy('name', $direction)->orderBy('id'),
            'type' => $query->orderBy('type', $direction)->orderByDesc('created_at')->orderByDesc('id'),
            default => $query->orderBy('created_at', $direction)->orderBy('id', $direction),
        };

        $perPage = min(max((int) $request->query('per_page', self::DEFAULT_PER_PAGE), 1), self::MAX_PER_PAGE);

        $reports = $query->paginate($perPage);
        $reports->through(fn (AdminReport $report) => new AdminReportResource($report));

        $payload = $this->successWithPagination($reports, 'Reports retrieved')->getData(true);
        $payload['meta']['summary'] = $this->summary();

        return response()->json($payload);
    }

    /**
     * GET /api/v1/admin/reports/options
     * The allowed values for the "create report" form.
     */
    public function options(): JsonResponse
    {
        return $this->success([
            'types' => AdminReport::TYPES,
            'period_types' => AdminReport::PERIOD_TYPES,
            'formats' => AdminReport::FORMATS,
        ], 'Report options retrieved');
    }

    /**
     * POST /api/v1/admin/reports
     * Works out the numbers now and keeps them (they never change later).
     */
    public function store(StoreAdminReportRequest $request, AdminReportService $service): JsonResponse
    {
        $admin = Auth::user();
        $data = $request->validated();

        $custom = $data['period_type'] === AdminReport::PERIOD_CUSTOM;
        $period = $service->period(
            $data['period_type'],
            $custom ? $data['start_date'] : null,
            $custom ? $data['end_date'] : null,
        );

        $report = AdminReport::create([
            'created_by' => $admin->id,
            'created_by_name' => $admin->name,
            'name' => trim($data['name']),
            'type' => $data['type'],
            'period_type' => $data['period_type'],
            'start_date' => $period['start_date'],
            'end_date' => $period['end_date'],
            'format' => $data['format'],
            'data' => $service->build($data['type'], $period),
            'generated_at' => now(),
        ]);

        AuditLog::record(
            type: AuditLog::TYPE_CREATE,
            action: 'Generated Report',
            location: AuditLog::LOCATION_REPORTS,
            actor: $admin,
            target: $report,
            details: "Generated a {$report->type} report.",
        );

        return $this->success(new AdminReportDetailResource($report), 'Report generated successfully', 201);
    }

    /**
     * GET /api/v1/admin/reports/{adminReport}
     * The preview: the saved numbers, exactly as they were generated.
     */
    public function show(AdminReport $adminReport): JsonResponse
    {
        return $this->success(new AdminReportDetailResource($adminReport), 'Report retrieved');
    }

    /**
     * PATCH /api/v1/admin/reports/{adminReport}  (rename only)
     */
    public function update(UpdateAdminReportRequest $request, AdminReport $adminReport): JsonResponse
    {
        $oldName = $adminReport->name;

        $adminReport->update(['name' => trim($request->validated('name'))]);

        AuditLog::record(
            type: AuditLog::TYPE_UPDATE,
            action: 'Renamed Report',
            location: AuditLog::LOCATION_REPORTS,
            actor: Auth::user(),
            target: $adminReport,
            details: "Renamed a report from \"{$oldName}\".",
        );

        return $this->success(new AdminReportResource($adminReport), 'Report renamed successfully');
    }

    /**
     * DELETE /api/v1/admin/reports/{adminReport}
     */
    public function destroy(AdminReport $adminReport): JsonResponse
    {
        AuditLog::record(
            type: AuditLog::TYPE_DELETE,
            action: 'Deleted Report',
            location: AuditLog::LOCATION_REPORTS,
            actor: Auth::user(),
            target: $adminReport,
            details: 'Deleted a platform report.',
        );

        $adminReport->delete();

        return $this->success(null, 'Report deleted successfully');
    }

    /**
     * The 2 cards above the list (not affected by the filters).
     *
     * @return array<string, mixed>
     */
    private function summary(): array
    {
        $monthStart = Carbon::now(AdminReportService::TIMEZONE)->startOfMonth()->setTimezone(config('app.timezone'));

        $total = AdminReport::count();
        $thisMonth = AdminReport::where('created_at', '>=', $monthStart)->count();

        return [
            'total_reports' => $total,
            'reports_this_month' => $thisMonth,
            'reports_this_month_percent' => $total > 0 ? round($thisMonth / $total * 100, 1) : 0.0,
        ];
    }
}