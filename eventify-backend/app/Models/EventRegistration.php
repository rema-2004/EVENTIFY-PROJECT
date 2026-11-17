<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

class EventRegistration extends Model
{
    use HasFactory;

    // ── Status constants ──────────────────────────────────────
    public const STATUS_PENDING   = 'pending';
    public const STATUS_CONFIRMED = 'confirmed';
    public const STATUS_REJECTED  = 'rejected';
    public const STATUS_CANCELLED = 'cancelled';

    /**
     * A rejection is final: a person the organization rejected (alone or
     * inside a team) cannot register for the same event again.
     */
    public const MAX_REJECTIONS = 1;

    protected $fillable = [
        'event_id',
        'user_id',
        'team_id',
        'status',
        'registered_at',
        'rejection_reason',
        'rejection_count',
        'reviewed_at',
    ];

    protected function casts(): array
    {
        return [
            'registered_at'   => 'datetime',
            'reviewed_at'     => 'datetime',
            'rejection_count' => 'integer',
        ];
    }

    /**
     * Auto-fills "registered_at" so any creation path — controller,
     * seeder, tinker — gets an accurate timestamp without relying on
     * the controller to remember to set it.
     */
    protected static function booted(): void
    {
        static::creating(function (EventRegistration $registration) {
            if (empty($registration->registered_at)) {
               $registration->registered_at = Carbon::now();
            }
        });
    }

    // ── Relationships ─────────────────────────────────────────
    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function team(): BelongsTo
    {
        return $this->belongsTo(Team::class);
    }

    // ── Status helpers ────────────────────────────────────────
    public function isPending(): bool
    {
        return $this->status === self::STATUS_PENDING;
    }

    public function isConfirmed(): bool
    {
        return $this->status === self::STATUS_CONFIRMED;
    }

    public function isRejected(): bool
    {
        return $this->status === self::STATUS_REJECTED;
    }

    public function isCancelled(): bool
    {
        return $this->status === self::STATUS_CANCELLED;
    }

    /**
     * Whether this registration still counts as an active participation
     * (pending or confirmed). Rejected/cancelled ones don't.
     */
    public function isActive(): bool
    {
        return in_array($this->status, [
            self::STATUS_PENDING,
            self::STATUS_CONFIRMED,
        ], true);
    }

    /**
     * Whether the student is permanently blocked from applying to this
     * event again (rejected the maximum number of times).
     */
    public function isPermanentlyRejected(): bool
    {
        return $this->isRejected()
            && $this->rejection_count >= self::MAX_REJECTIONS;
    }

    /**
     * Whether the user was rejected from this event for good, as an
     * individual or as a member of a rejected team. Checked before any
     * path that would register them again (solo, create team, join team).
     */
    public static function isBlockedFromEvent(int $eventId, int $userId): bool
    {
        return static::where('event_id', $eventId)
            ->where('user_id', $userId)
            ->where('status', self::STATUS_REJECTED)
            ->where('rejection_count', '>=', self::MAX_REJECTIONS)
            ->exists();
    }

    // ── Scopes ────────────────────────────────────────────────
    public function scopeConfirmed(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_CONFIRMED);
    }
}