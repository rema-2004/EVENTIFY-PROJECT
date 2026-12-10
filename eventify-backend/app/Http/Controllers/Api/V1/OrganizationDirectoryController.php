<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\OrganizationProfileResource;
use App\Models\Organization;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;

class OrganizationDirectoryController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/v1/organizations/{slug}   (signed-in students)
     *
     * Public page of an approved organization with its published events.
     * Pending, rejected, suspended and deleted organizations are 404.
     */
    public function show(string $slug): JsonResponse
    {
        $organization = Organization::where('slug', $slug)
            ->where('status', Organization::STATUS_APPROVED)
            ->first();

        if (! $organization) {
            return $this->error('Organization not found.', 404);
        }

        $organization->setRelation(
            'events',
            $organization->events()
                ->published()
                ->with('competition')
                ->latest()
                ->limit(50)
                ->get()
        );

        return $this->success(new OrganizationProfileResource($organization));
    }
}