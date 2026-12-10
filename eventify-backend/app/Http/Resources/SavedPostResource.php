<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\SavedPost
 */
class SavedPostResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'saved_at' => $this->created_at?->toIso8601String(),
            // Requires eager-loading 'post.organization' and 'post.event.competition'.
            'post' => $this->whenLoaded('post', fn () => new PostResource($this->post)),
        ];
    }
}