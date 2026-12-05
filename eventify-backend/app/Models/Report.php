<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Report extends Model
{
    public const TYPE_EVENT_PERFORMANCE = 'event_performance';
    public const TYPE_REGISTRATIONS = 'registrations';
    public const TYPE_PARTICIPANTS = 'participants';
    public const TYPE_ENGAGEMENT = 'engagement';
    public const TYPE_COMPREHENSIVE = 'comprehensive';

    public const TYPES = [
        self::TYPE_EVENT_PERFORMANCE,
        self::TYPE_REGISTRATIONS,
        self::TYPE_PARTICIPANTS,
        self::TYPE_ENGAGEMENT,
        self::TYPE_COMPREHENSIVE,
    ];

    public const PERIOD_THIS_WEEK = 'this_week';
    public const PERIOD_THIS_MONTH = 'this_month';
    public const PERIOD_LAST_3_MONTHS = 'last_3_months';
    public const PERIOD_THIS_YEAR = 'this_year';
    public const PERIOD_CUSTOM = 'custom';

    public const PERIOD_TYPES = [
        self::PERIOD_THIS_WEEK,
        self::PERIOD_THIS_MONTH,
        self::PERIOD_LAST_3_MONTHS,
        self::PERIOD_THIS_YEAR,
        self::PERIOD_CUSTOM,
    ];

    public const FORMAT_PDF = 'pdf';
    public const FORMAT_EXCEL = 'excel';

    public const FORMATS = [self::FORMAT_PDF, self::FORMAT_EXCEL];

    protected $fillable = [
        'organization_id',
        'name',
        'type',
        'event_id',
        'period_type',
        'start_date',
        'end_date',
        'format',
        'data',
        'generated_at',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'end_date' => 'date',
            'data' => 'array',
            'generated_at' => 'datetime',
        ];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class);
    }
}