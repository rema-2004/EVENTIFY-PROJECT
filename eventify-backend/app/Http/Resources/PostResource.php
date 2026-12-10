<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PostResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'type' => $this->type,
            'title' => $this->title,
            'body' => $this->body,
            'details' => $this->details,
            'image' => $this->image ? asset('storage/' . $this->image) : null,
            // The linked event, only while it is published (so the link
            // always opens). Requires eager-loading 'event'.
            'event' => $this->relationLoaded('event') && $this->event && $this->event->isPublished()
                ? [
                    'id' => $this->event->id,
                    'slug' => $this->event->slug,
                    'title' => $this->event->title,
                    'type' => $this->event->type,
                    'registration_deadline' => $this->event->registration_deadline?->toIso8601String(),
                    // Competitions only; null for other event types.
                    'prize' => $this->event->relationLoaded('competition') ? $this->event->competition?->prize : null,
                ]
                : null,
            'organization' => $this->whenLoaded('organization', fn () => [
                'id' => $this->organization->id,
                'name' => $this->organization->name,
                'slug' => $this->organization->slug,
                'logo' => $this->organization->logo ? asset('storage/' . $this->organization->logo) : null,
                'is_verified' => $this->organization->isApproved(),
            ]),
            // Whether the signed-in student saved it. Only present in the
            // student's views, where the controller works it out.
            'is_saved' => $this->when(
                array_key_exists('is_saved', $this->resource->getAttributes()),
                fn () => (bool) $this->resource->getAttribute('is_saved')
            ),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}