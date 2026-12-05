<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A report as shown in the list (no numbers). See ReportDetailResource.
 */
class ReportResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'type' => $this->type,
            'event' => $this->event
                ? ['slug' => $this->event->slug, 'title' => $this->event->title]
                : null,
            'period' => [
                'type' => $this->period_type,
                'start_date' => $this->start_date?->format('Y-m-d'),
                'end_date' => $this->end_date?->format('Y-m-d'),
            ],
            'format' => $this->format,
            'generated_at' => $this->generated_at?->toIso8601String(),
        ];
    }
}