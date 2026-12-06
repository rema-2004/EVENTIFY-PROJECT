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
            // The reason of the last rejection and how many times it happened.
            'admin_notes' => $this->admin_notes,
            'rejection_count' => (int) $this->rejection_count,
            'can_reapply' => $this->canReapply(),
            // The documents sent with the request (the file itself is
            // downloaded from the license route, never from a public URL).
            'documents' => $this->whenLoaded('documents', fn () => $this->documents->map(fn ($document) => [
                'name' => $document->original_name,
                'mime_type' => $document->mime_type,
                'size' => (int) $document->size,
                'uploaded_at' => $document->created_at?->toIso8601String(),
            ])->values()),
            'documents_count' => $this->whenLoaded('documents', fn () => $this->documents->count()),
            // Published and completed events ("previous events").
            'events_count' => $this->when(
                array_key_exists('events_count', $this->resource->getAttributes()),
                fn () => (int) $this->events_count
            ),
        ]);
    }
}