<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A TeamMember row seen as a "join request" (leader dashboard).
 * The requester's name, photo, headline and skills (load 'user.skills').
 */
class TeamJoinRequestResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'status' => $this->status,
            'requested_at' => $this->requested_at?->toIso8601String(),
            'responded_at' => $this->responded_at?->toIso8601String(),
            'user' => $this->whenLoaded('user', fn () => [
                'id' => $this->user->id,
                'name' => $this->user->name,
                'avatar' => $this->user->avatar ? asset('storage/' . $this->user->avatar) : null,
                // The "specialization" shown on the card.
                'headline' => $this->user->headline,
                'skills' => $this->user->relationLoaded('skills')
                    ? $this->user->skills->pluck('name')->values()
                    : [],
            ]),
        ];
    }
}