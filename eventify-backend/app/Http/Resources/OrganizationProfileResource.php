<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * What a signed-in student may see on an organization's public page.
 * No email, phone, representative details, license or admin notes.
 */
class OrganizationProfileResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'logo' => $this->logo ? asset('storage/' . $this->logo) : null,
            'type' => $this->type,
            'description' => $this->description,
            'website' => $this->website,
            'city' => $this->city,
            'country' => $this->country,
            // Only approved organizations have a public page, so this is
            // always true; kept so the frontend can show a badge.
            'is_verified' => $this->isApproved(),
            'verified_at' => $this->verified_at?->toIso8601String(),
            'joined_at' => $this->created_at?->toIso8601String(),
            'events' => $this->whenLoaded('events', fn () => EventResource::collection($this->events)),
        ];
    }
}