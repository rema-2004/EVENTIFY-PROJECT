<?php

namespace App\Http\Resources;

use App\Models\Competition;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class EventResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        // Approved count is always returned, even for events without a capacity.
        $accepted = $this->confirmedCount();

        // Seats approved teams keep for a replacement are not free either.
        // Only events with a capacity have free seats; capacity = null means
        // seats_left stays null and is_full stays false.
        $seatsLeft = $this->capacity !== null
            ? max(0, $this->capacity - $accepted - $this->reservedSeatsCount())
            : null;

        return [
            'id' => $this->id,
            'title' => $this->title,
            'slug' => $this->slug,
            'description' => $this->description,
            'type' => $this->type,
            'cover_image' => $this->resolveCoverImageUrl(),
            'location' => $this->location,
            'requirements' => $this->requirements,
            'start_date' => $this->start_date?->toIso8601String(),
            'end_date' => $this->end_date?->toIso8601String(),
            'registration_start_date' => $this->registration_start_date?->toIso8601String(),
            'registration_deadline' => $this->registration_deadline?->toIso8601String(),
            'status' => $this->status,
            'admin_notes' => $this->admin_notes,
            // displayStatus() only computes upcoming/live/ended for PUBLISHED events,
            // so it returns null for draft / pending_review / rejected / etc.
            // Fall back to the workflow status so this field is never null.
            'display_status' => $this->displayStatus() ?? $this->status,
            'is_registration_open' => $this->isRegistrationOpen(),
            // not_started / open / closed (null while the event is not published).
            'registration_status' => $this->registrationStatus(),

            // Seats. capacity = null means no limit; then seats_left / is_full
            // are null / false too.
            'capacity' => $this->capacity,
            'approved_count' => $accepted,
            'seats_left' => $seatsLeft,
            'is_full' => $seatsLeft !== null && $seatsLeft <= 0,

            // Only present for type = 'competition'; null otherwise.
            'team_size' => $this->whenLoaded('competition', fn () => $this->competition?->team_size),
            'prize' => $this->whenLoaded('competition', fn () => $this->competition?->prize),
            // Participation rules. Older competitions have no stored
            // participation_type; it means "both", so we return 'both'
            // and the frontend never has to handle null.
            'participation_type' => $this->whenLoaded('competition', fn () => $this->competition
                ? ($this->competition->participation_type ?? Competition::PARTICIPATION_BOTH)
                : null),
            'min_team_size' => $this->whenLoaded('competition', fn () => $this->competition?->min_team_size),
            'max_team_size' => $this->whenLoaded('competition', fn () => $this->competition?->max_team_size),
            'allows_solo' => $this->whenLoaded('competition', fn () => $this->competition?->allowsSolo()),

            // Admins see the full organization; everyone else only its name and logo.
            'organization' => $this->whenLoaded('organization', fn () => ($request->user() instanceof \App\Models\User && $request->user()->isAdmin())
                ? new AdminOrganizationResource($this->organization)
                : new OrganizationPublicResource($this->organization)),

            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }

    private function resolveCoverImageUrl(): ?string
    {
        if (! $this->cover_image) {
            return null;
        }

        if (str_starts_with($this->cover_image, 'http')) {
            return $this->cover_image;
        }

        /** @var \Illuminate\Filesystem\FilesystemAdapter $disk */
        $disk = Storage::disk('public');

        return $disk->url($this->cover_image);
    }
}