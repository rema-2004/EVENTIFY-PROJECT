<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Post extends Model
{
    public const TYPE_GENERAL = 'general';
    public const TYPE_NEW_EVENT = 'new_event';
    public const TYPE_DEADLINE_REMINDER = 'deadline_reminder';
    public const TYPE_RESULTS = 'results';

    protected $fillable = [
        'organization_id',
        'event_id',
        'type',
        'title',
        'body',
        'details',
        'image',
    ];

    /** @return array<int, string> */
    public static function types(): array
    {
        return [
            self::TYPE_GENERAL,
            self::TYPE_NEW_EVENT,
            self::TYPE_DEADLINE_REMINDER,
            self::TYPE_RESULTS,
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

    /** Type and search filters shared by the organization and student lists. */
    public function scopeFilter(Builder $query, array $filters): Builder
    {
        if (in_array($filters['type'] ?? null, self::types(), true)) {
            $query->where('type', $filters['type']);
        }

        if ($search = trim((string) ($filters['search'] ?? ''))) {
            $like = '%' . addcslashes($search, '%_\\') . '%';

            $query->where(fn (Builder $q) => $q->where('title', 'like', $like)->orWhere('body', 'like', $like));
        }

        return $query;
    }
}