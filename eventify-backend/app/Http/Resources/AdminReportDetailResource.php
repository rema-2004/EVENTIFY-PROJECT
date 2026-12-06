<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;

/**
 * One admin report with its frozen numbers ("snapshot"), for the preview
 * and for the frontend to build the pdf/excel file from.
 */
class AdminReportDetailResource extends AdminReportResource
{
    public function toArray(Request $request): array
    {
        return parent::toArray($request) + [
            'snapshot' => $this->data,
        ];
    }
}