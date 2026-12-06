<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An admin report as shown in the list (no numbers). See AdminReportDetailResource.
 */
class AdminReportResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'type' => $this->type,
            'period' => [
                'type' => $this->period_type,
                'start_date' => $this->start_date?->format('Y-m-d'),
                'end_date' => $this->end_date?->format('Y-m-d'),
            ],
            'created_by' => [
                'id' => $this->created_by,
                'name' => $this->created_by_name,
            ],
            'format' => $this->format,
            'generated_at' => $this->generated_at?->toIso8601String(),
        ];
    }
}