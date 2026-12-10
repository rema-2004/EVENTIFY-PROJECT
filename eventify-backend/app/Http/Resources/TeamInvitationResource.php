<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TeamInvitationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'status' => $this->status,
            'team' => $this->whenLoaded('team', fn () => [
                'id' => $this->team->id,
                'name' => $this->team->name,
                'description' => $this->team->description,
                'event' => $this->team->event ? [
                    'id' => $this->team->event->id,
                    'slug' => $this->team->event->slug,
                    'title' => $this->team->event->title,
                ] : null,
            ]),
            'invited_by' => $this->whenLoaded('inviter', fn () => [
                'id' => $this->inviter->id,
                'name' => $this->inviter->name,
            ]),
            'student' => $this->whenLoaded('invitee', fn () => [
                'id' => $this->invitee->id,
                'name' => $this->invitee->name,
                'major' => $this->invitee->major,
                'city' => $this->invitee->city,
            ]),
            'responded_at' => $this->responded_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}