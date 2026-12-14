<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\Course
 */
class CourseResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        // The certificate is private: only its owner (a student, never an
        // organization token that happens to share the id) sees it.
        $viewer = $request->user();
        $isOwner = $viewer instanceof User && $viewer->id === $this->user_id;

        return [
            'id' => $this->id,
            'title' => $this->title,
            'provider' => $this->provider,
            'completed_at' => $this->completed_at?->toDateString(),
            'is_completed' => $this->isCompleted(),
            'has_certificate' => $this->when($isOwner, fn () => $this->hasCertificate()),
            'certificate_name' => $this->when($isOwner, fn () => $this->certificate_original_name),
            // "pdf" or "image", null without a certificate.
            'certificate_type' => $this->when($isOwner, fn () => $this->certificateType()),
            // The file needs the student's token, so the page fetches it with it.
            'certificate_url' => $this->when(
                $isOwner && $this->hasCertificate(),
                fn () => url("/api/v1/my/courses/{$this->id}/certificate")
            ),
            'created_at' => $this->created_at?->toIso8601String(),
            // Only present when the controller explicitly eager-loads 'user'.
            'user' => $this->whenLoaded('user', fn () => new UserResource($this->user)),
        ];
    }
}