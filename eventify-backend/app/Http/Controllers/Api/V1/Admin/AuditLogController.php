<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AuditLogIndexRequest;
use App\Http\Resources\AuditLogResource;
use App\Models\AuditLog;
use App\Traits\ApiResponse;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AuditLogController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/v1/admin/audit-logs
     * Newest first, 15 per page. Every filter is optional:
     * type, role, status, location, sensitive (1/0), from, to, search.
     */
    public function index(AuditLogIndexRequest $request): JsonResponse
    {
        $query = $this->filtered($request);

        $logs = $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate(15)
            ->withQueryString();

        $logs->through(fn (AuditLog $log) => new AuditLogResource($log));

        return $this->successWithPagination($logs, 'Audit logs retrieved');
    }

    /**
     * GET /api/v1/admin/audit-logs/summary
     * The four numbers on top of the Audit Log page. Counted over the
     * whole log — not affected by the list filters.
     */
    public function summary(): JsonResponse
    {
        return $this->success([
            'total' => AuditLog::count(),
            'today' => AuditLog::whereBetween('created_at', [today(), today()->endOfDay()])->count(),
            'sensitive' => AuditLog::where('is_sensitive', true)->count(),
            'failed' => AuditLog::where('status', AuditLog::STATUS_FAILED)->count(),
        ], 'Audit log summary retrieved');
    }

    private const EXPORT_LIMIT = 10000;

    /**
     * GET /api/v1/admin/audit-logs/export
     * Same filters as the list (type, role, status, location, sensitive,
     * from, to, search), no pagination: a CSV of the matching rows,
     * newest first, up to 10,000 rows.
     */
    public function export(AuditLogIndexRequest $request): StreamedResponse
    {
        $query = $this->filtered($request)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(self::EXPORT_LIMIT);

        // Sensitive: the log leaves the platform.
        AuditLog::record(
            type: AuditLog::TYPE_EXPORT,
            action: 'Exported Audit Log',
            location: AuditLog::LOCATION_SECURITY,
            actor: Auth::user(),
            sensitive: true,
            details: 'The audit log was exported as CSV.',
            metadata: ['filters' => array_keys($request->validated())],
        );

        $filename = 'audit-log-' . now()->format('Y-m-d-His') . '.csv';

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');

            // UTF-8 BOM so Excel opens Arabic text correctly.
            fwrite($out, "\xEF\xBB\xBF");

            fputcsv($out, [
                'Time', 'Actor', 'Role', 'Type', 'Action', 'Location',
                'Target', 'Status', 'Sensitive', 'IP address', 'Details',
            ]);

            foreach ($query->cursor() as $log) {
                fputcsv($out, array_map([$this, 'safeCell'], [
                    $log->created_at?->format('Y-m-d H:i:s'),
                    $log->actor_name,
                    $log->actor_role,
                    $log->type,
                    $log->action,
                    $log->location,
                    $log->target_label,
                    $log->status,
                    $log->is_sensitive ? 'yes' : 'no',
                    $log->ip_address,
                    $log->details,
                ]));
            }

            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * A cell that starts with = + - @ would run as a formula when the
     * file is opened in Excel. A leading quote makes it plain text.
     */
    private function safeCell(mixed $value): string
    {
        $text = (string) ($value ?? '');

        return $text !== '' && in_array($text[0], ['=', '+', '-', '@', "\t", "\r"], true)
            ? "'" . $text
            : $text;
    }

    private function filtered(AuditLogIndexRequest $request): Builder
    {
        $query = AuditLog::query();

        foreach (['type', 'status', 'location'] as $column) {
            if ($request->filled($column)) {
                $query->where($column, $request->input($column));
            }
        }

        // The 'role' filter matches the actor's role label.
        if ($request->filled('role')) {
            $query->where('actor_role', $request->input('role'));
        }

        if ($request->filled('sensitive')) {
            $query->where('is_sensitive', $request->boolean('sensitive'));
        }

        if ($request->filled('from')) {
            $query->where('created_at', '>=', Carbon::parse($request->input('from'))->startOfDay());
        }

        if ($request->filled('to')) {
            $query->where('created_at', '<=', Carbon::parse($request->input('to'))->endOfDay());
        }

        if ($request->filled('search')) {
            $term = '%' . $request->input('search') . '%';

            $query->where(function ($q) use ($term) {
                $q->where('actor_name', 'like', $term)
                    ->orWhere('action', 'like', $term)
                    ->orWhere('target_label', 'like', $term)
                    ->orWhere('ip_address', 'like', $term)
                    ->orWhere('details', 'like', $term);
            });
        }

        return $query;
    }
}