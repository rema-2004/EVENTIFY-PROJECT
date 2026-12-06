<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AdminReport extends Model
{
    public const TYPE_USERS = 'users';
    public const TYPE_EVENTS = 'events';
    public const TYPE_REGISTRATIONS = 'registrations';
    public const TYPE_ORGANIZATIONS = 'organizations';

    // The platform performance type is not built yet.
    public const TYPES = [
        self::TYPE_USERS,
        self::TYPE_EVENTS,
        self::TYPE_REGISTRATIONS,
        self::TYPE_ORGANIZATIONS,
    ];

    public const PERIOD_TODAY = 'today';
    public const PERIOD_THIS_WEEK = 'this_week';
    public const PERIOD_THIS_MONTH = 'this_month';
    public const PERIOD_LAST_3_MONTHS = 'last_3_months';
    public const PERIOD_THIS_YEAR = 'this_year';
    public const PERIOD_CUSTOM = 'custom';

    public const PERIOD_TYPES = [
        self::PERIOD_TODAY,
        self::PERIOD_THIS_WEEK,
        self::PERIOD_THIS_MONTH,
        self::PERIOD_LAST_3_MONTHS,
        self::PERIOD_THIS_YEAR,
        self::PERIOD_CUSTOM,
    ];

    public const FORMATS = ['pdf', 'excel'];

    protected $fillable = [
        'created_by',
        'created_by_name',
        'name',
        'type',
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

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}