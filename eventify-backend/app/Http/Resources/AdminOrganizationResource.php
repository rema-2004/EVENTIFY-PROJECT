<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;

/**
 * The organization as the ADMIN sees it: everything in OrganizationResource
 * plus what the organization sent with its verification request. The
 * representative's details are for the admin only, so they never appear
 * in any other response.
 */
class AdminOrganizationResource extends OrganizationResource
{
    public function toArray(Request $request): array
    {
        return array_merge(parent::toArray($request), [
            'representative_name' => $this->representative_name,
            'representative_title' => $this->representative_title,
            'representative_phone' => $this->representative_phone,
            'verification_submitted_at' => $this->verification_submitted_at?->toIso8601String(),
        ]);
    }
}