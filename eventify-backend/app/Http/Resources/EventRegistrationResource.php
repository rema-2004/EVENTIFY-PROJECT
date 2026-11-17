<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EventRegistrationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'status' => $this->status,
            // Set when the person is a member of a team. The organization
            // shows these people inside their team, not as individuals.
            'team_id' => $this->team_id,
            'is_team_member' => $this->team_id !== null,
            'registered_at' => $this->registered_at?->toIso8601String(),
            // Set only when the organization rejected the registration.
            'rejection_reason' => $this->rejection_reason,
            // When the organization approved or rejected it (null while pending).
            'reviewed_at' => $this->reviewed_at?->toIso8601String(),
            // A rejection is final, so this is always false.
            'can_reapply' => $this->isRejected() && ! $this->isPermanentlyRejected(),
            'event' => $this->whenLoaded('event', fn () => new EventResource($this->event)),
            'team' => $this->whenLoaded('team', fn () => $this->team ? new TeamResource($this->team) : null),
            // Only present when the controller explicitly eager-loads
            // 'user' — relevant for admin/leader views, not for the
            // current user's own "/my/registrations" listing.
            'user' => $this->whenLoaded('user', fn () => new UserResource($this->user)),
        ];
    }
}