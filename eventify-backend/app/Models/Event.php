<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Event extends Model
{
    use HasFactory, SoftDeletes;

    // ── Type constants ────────────────────────────────────────
    // Final taxonomy: competition, workshop, event, course.
    // All 4 share identical fields on this table — ONLY "competition"
    // has extra fields (team_size, prize), stored in the "competitions"
    // extension table. workshop/event/course need no extension table.
    public const TYPE_COMPETITION = 'competition';
    public const TYPE_WORKSHOP = 'workshop';
    public const TYPE_EVENT = 'event';
    public const TYPE_COURSE = 'course';

    // ── Status constants ──────────────────────────────────────
    // "status" = admin workflow state (draft/pending_review/published/...).
    public const STATUS_DRAFT = 'draft';
    public const STATUS_PENDING_REVIEW = 'pending_review';
    public const STATUS_PUBLISHED = 'published';
    public const STATUS_REJECTED = 'rejected';
    public const STATUS_CANCELLED = 'cancelled';
    public const STATUS_COMPLETED = 'completed';

    // ── Display status constants ──────────────────────────────
    // "display status" = computed LIVE from dates, only meaningful when
    // status = published. NEVER stored in the database — always derived
    // at request time so it's instantly accurate with no scheduled job.
    public const DISPLAY_UPCOMING = 'upcoming';
    public const DISPLAY_LIVE = 'live';
    public const DISPLAY_ENDED = 'ended';

    protected $fillable = [
        'organization_id',
        'created_by',
        'title',
        'slug',
        'description',
        'type',
        'cover_image',
        'location',
        'requirements',
        'start_date',
        'end_date',
        'registration_start_date',
        'registration_deadline',
        'capacity',
        'status',
        'admin_notes',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'datetime',
            'end_date' => 'datetime',
            'registration_start_date' => 'datetime',
            'registration_deadline' => 'datetime',
            'capacity' => 'integer',
        ];
    }

    // ── Route model binding via slug ─────────────────────────
    // Makes /events/{event} resolve by slug instead of id —
    // e.g. /events/global-ai-innovation-challenge instead of /events/17.
    public function getRouteKeyName(): string
    {
        return 'slug';
    }

    // ── Relationships ─────────────────────────────────────────
    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * Extra fields available only when type = 'competition'.
     * Null for workshop / event / course.
     */
    public function competition(): HasOne
    {
        return $this->hasOne(Competition::class, 'id');
    }

    public function registrations(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(EventRegistration::class);
    }

    /**
     * Teams only ever exist for type = 'competition'.
     */
    public function teams(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(Team::class);
    }

    // ── Status helpers ────────────────────────────────────────
    public function isPublished(): bool
    {
        return $this->status === self::STATUS_PUBLISHED;
    }

    public function isPendingReview(): bool
    {
        return $this->status === self::STATUS_PENDING_REVIEW;
    }

    // ── Registration window ───────────────────────────────────
    public const REGISTRATION_NOT_STARTED = 'not_started';
    public const REGISTRATION_OPEN = 'open';
    public const REGISTRATION_CLOSED = 'closed';

    /**
     * When registration closes: the registration deadline, or the start of
     * the event when no deadline was set.
     */
    public function registrationClosesAt(): ?\Illuminate\Support\Carbon
    {
        return $this->registration_deadline ?? $this->start_date;
    }

    /**
     * not_started / open / closed, computed live from the dates.
     * Null when the event is not published (there is no window then).
     */
    public function registrationStatus(): ?string
    {
        if (! $this->isPublished()) {
            return null;
        }

        $now = now();

        if ($this->registration_start_date && $this->registration_start_date->greaterThan($now)) {
            return self::REGISTRATION_NOT_STARTED;
        }

        $closesAt = $this->registrationClosesAt();

        if ($closesAt && ! $closesAt->greaterThan($now)) {
            return self::REGISTRATION_CLOSED;
        }

        return self::REGISTRATION_OPEN;
    }

    /**
     * Registration is open only while the window is open AND there is a
     * seat left: a full event is not open for registration even though
     * its dates still say so.
     */
    public function isRegistrationOpen(): bool
    {
        return $this->registrationStatus() === self::REGISTRATION_OPEN && ! $this->isFull();
    }

    /**
     * Why registering is not possible right now, or null when it is.
     */
    public function registrationBlockedMessage(): ?string
    {
        return match ($this->registrationStatus()) {
            self::REGISTRATION_NOT_STARTED => 'Registration has not started yet.',
            self::REGISTRATION_OPEN => null,
            default => 'Registration is closed for this event.',
        };
    }

    /**
     * People whose registration the organization has accepted.
     */
    public function confirmedCount(): int
    {
        return $this->registrations()
            ->where('status', EventRegistration::STATUS_CONFIRMED)
            ->count();
    }

    /**
     * Seats that approved teams keep for members who left, so replacements
     * always find a place. They only count while registration is not closed:
     * once it closes nobody can be added, so the seats are free again.
     */
    public function reservedSeatsCount(): int
    {
        if ($this->registrationStatus() === self::REGISTRATION_CLOSED) {
            return 0;
        }

        return (int) Team::where('event_id', $this->id)
            ->where('submission_status', Team::SUBMISSION_APPROVED)
            ->where('status', Team::STATUS_OPEN)
            ->sum('reserved_seats');
    }

    /**
     * Seats nobody has taken or reserved. Null when there is no capacity.
     */
    public function freeSeats(): ?int
    {
        if ($this->capacity === null) {
            return null;
        }

        return max(0, $this->capacity - $this->confirmedCount() - $this->reservedSeatsCount());
    }

    /**
     * True when a capacity is set and every seat is taken by an accepted
     * registration or kept by an approved team. No capacity = never full.
     */
    public function isFull(): bool
    {
        return $this->capacity !== null && $this->freeSeats() <= 0;
    }

    public function isCompetition(): bool
    {
        return $this->type === self::TYPE_COMPETITION;
    }

    /**
     * The user-facing status, computed live from dates.
     * Only meaningful for published events — returns null for
     * draft / pending_review / rejected / cancelled events, since
     * "Upcoming/Live/Ended" only applies to events the public can see.
     */
    public function displayStatus(): ?string
    {
        if (! $this->isPublished()) {
            return null;
        }

        if (! $this->start_date || ! $this->end_date) {
            return null; // dates not set yet — shouldn't normally happen for published events
        }

        $now = now();

        if ($this->start_date->greaterThan($now)) {
            return self::DISPLAY_UPCOMING;
        }

        if ($this->end_date->lessThan($now)) {
            return self::DISPLAY_ENDED;
        }

        // start_date <= now <= end_date (inclusive both ends)
        return self::DISPLAY_LIVE;
    }

    // ── Query scopes ──────────────────────────────────────────
    public function scopePublished(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_PUBLISHED);
    }

    public function scopePendingReview(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_PENDING_REVIEW);
    }

    public function scopeOfType(Builder $query, string $type): Builder
    {
        return $query->where('type', $type);
    }

    public function scopeUpcoming(Builder $query): Builder
    {
        return $query->published()->where('start_date', '>', now());
    }

    public function scopeLive(Builder $query): Builder
    {
        return $query->published()
            ->where('start_date', '<=', now())
            ->where('end_date', '>=', now());
    }

    public function scopeEnded(Builder $query): Builder
    {
        return $query->published()->where('end_date', '<', now());
    }

    public function scopeRegistrationOpen(Builder $query): Builder
    {
        return $query->published()
            ->where(function (Builder $q) {
                $q->whereNull('registration_start_date')
                    ->orWhere('registration_start_date', '<=', now());
            })
            ->where(function (Builder $q) {
                // Closes at the deadline, or at the start when there is none.
                $q->where('registration_deadline', '>', now())
                    ->orWhere(function (Builder $q) {
                        $q->whereNull('registration_deadline')
                            ->where(function (Builder $q) {
                                $q->whereNull('start_date')->orWhere('start_date', '>', now());
                            });
                    });
            });
    }

    /**
     * Combined filter scope for the future public Events listing endpoint.
     * Usage: Event::filter(['type' => 'workshop', 'search' => 'AI'])->get();
     */
    public function scopeFilter(Builder $query, array $filters): Builder
    {
        return $query
            ->when($filters['type'] ?? null, fn (Builder $q, string $type) => $q->ofType($type))
            ->when($filters['search'] ?? null, fn (Builder $q, string $search) =>
                $q->where('title', 'like', "%{$search}%")
            );
    }
}