<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TeamResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'max_members' => $this->max_members,
            'approved_members_count' => $this->whenCounted('approvedMembers'),
            'is_recruiting' => $this->is_recruiting,
            // The published vacancy (what the team is looking for), shown
            // only while the team is looking for members.
            'vacancy' => $this->is_recruiting && $this->resource->hasVacancy() ? [
                'role' => $this->vacancy_role,
                'skills' => $this->vacancy_skills ?? [],
                'description' => $this->vacancy_description,
            ] : null,
            // Seats of the event capacity this approved team keeps for a
            // replacement until registration closes.
            'reserved_seats' => (int) $this->reserved_seats,
            // An approved team under the minimum size: its leader must add
            // members before registration closes. Always false otherwise.
            'is_below_minimum' => $this->resource->isBelowMinimum(
                array_key_exists('approved_members_count', $this->resource->getAttributes())
                    ? (int) $this->resource->approved_members_count
                    : null
            ),
            'status' => $this->status,
            'submission_status' => $this->submission_status,
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'reviewed_at' => $this->reviewed_at?->toIso8601String(),
            // Shown so the leader knows what to fix before resubmitting.
            'rejection_reason' => $this->rejection_reason,
            // The competition this team entered, with its team size limits.
            // Requires eager-loading 'event.competition'.
            'event' => $this->whenLoaded('event', fn () => [
                'id' => $this->event->id,
                'slug' => $this->event->slug,
                'title' => $this->event->title,
                'min_team_size' => $this->event->competition?->min_team_size,
                'max_team_size' => $this->event->competition?->max_team_size,
            ]),
            'leader' => $this->whenLoaded('leader', fn () => [
                'id' => $this->leader->id,
                'name' => $this->leader->name,
            ]),
            'skills' => $this->whenLoaded('skills', fn () => $this->skills->pluck('name')),
            // Approved members only. Requires eager-loading 'approvedMembers.user'.
            'members' => $this->whenLoaded('approvedMembers', fn () => $this->approvedMembers->map(fn ($member) => [
                'user_id' => $member->user->id,
                'name' => $member->user->name,
                'role' => $member->role,
            ])),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}