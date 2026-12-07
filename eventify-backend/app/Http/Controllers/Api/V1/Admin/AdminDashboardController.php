<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdminDashboardRequest;
use App\Services\AdminDashboardService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;

class AdminDashboardController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/v1/admin/dashboard
     * Optional query:
     * - period: today | this_week | this_month (default) | last_3_months | this_year
     *   (the "this month" selector: the cards' change and the analytics)
     * - range: 7d | 30d | 3m (default) | 1y  (the platform growth chart)
     *
     * One response for the overview and the analytics tabs. See
     * AdminDashboardService for what every number means.
     */
    public function index(AdminDashboardRequest $request, AdminDashboardService $service): JsonResponse
    {
        return $this->success(
            $service->build(
                $request->validated('period') ?? AdminDashboardService::DEFAULT_PERIOD,
                $request->validated('range') ?? AdminDashboardService::DEFAULT_RANGE,
            ),
            'Dashboard retrieved'
        );
    }
}