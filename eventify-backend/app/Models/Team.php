<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Team extends Model
{
    use HasFactory, SoftDeletes;

    public const STATUS_OPEN = 'open';
    public const STATUS_CLOSED = 'closed';
    public const STATUS_DISQUALIFIED = 'disqualified';

    // Team submission flow: the leader builds the team, submits it to the
    // organization, and the organization approves or rejects the whole team.
    public const SUBMISSION_DRAFT = 'draft';
    public const SUBMISSION_SUBMITTED = 'submitted';
    public const SUBMISSION_APPROVED = 'approved';
    public const SUBMISSION_REJECTED = 'rejected';

    // Note: role constants (leader/member) live ONLY in TeamMember,
    // since "role" is a column on team_members, not on this table.
    // Always reference TeamMember::ROLE_LEADER, never duplicate it here.

    protected $fillable = [
        'event_id',
        'created_by',
        'name',
        'description',
        'max_members',
        'reserved_seats',
        'is_recruiting',
        'vacancy_role',
        'vacancy_skills',
        'vacancy_description',
        'status',
        'submission_status',
        'submitted_at',
        'reviewed_at',
        'rejection_reason',
    ];

    protected function casts(): array
    {
        return [
            'is_recruiting' => 'boolean',
            'vacancy_skills' => 'array',
            'submitted_at' => 'datetime',
            'reviewed_at' => 'datetime',
        ];
    }

    // ── Relationships ─────────────────────────────────────────
    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class);
    }

    public function leader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * ALL roster entries — pending, approved, rejected, left.
     * For active members only, use approvedMembers().
     */
    public function members(): HasMany
    {
        return $this->hasMany(TeamMember::class);
    }

    public function approvedMembers(): HasMany
    {
        return $this->members()->where('status', TeamMember::STATUS_APPROVED);
    }

    public function pendingRequests(): HasMany
    {
        return $this->members()->where('status', TeamMember::STATUS_PENDING);
    }

    public function invitations(): HasMany
    {
        return $this->hasMany(TeamInvitation::class);
    }

    public function pendingInvitations(): HasMany
    {
        return $this->invitations()->where('status', TeamInvitation::STATUS_PENDING);
    }

    public function skills(): BelongsToMany
    {
        return $this->belongsToMany(Skill::class, 'team_skills')
            ->withTimestamps();
    }

    public function registrations(): HasMany
    {
        return $this->hasMany(EventRegistration::class);
    }

    // ── Helpers ────────────────────────────────────────────────
    public function approvedMembersCount(): int
    {
        return $this->approvedMembers()->count();
    }

    public function isFull(): bool
    {
        return $this->approvedMembersCount() >= $this->max_members;
    }

    /**
     * Seats that are taken or promised: accepted members plus pending
     * invitations. A new invitation or approval must fit under max_members.
     */
    public function seatsTakenOrPromised(): int
    {
        return $this->approvedMembersCount() + $this->pendingInvitations()->count();
    }

    public function hasVacancy(): bool
    {
        return filled($this->vacancy_role);
    }

    public function isOpen(): bool
    {
        return $this->status === self::STATUS_OPEN;
    }

    public function isClosed(): bool
    {
        return $this->status === self::STATUS_CLOSED;
    }

    public function canAcceptNewMember(): bool
    {
        if (! $this->isOpen() || $this->isFull()) {
            return false;
        }

        // Draft and approved teams alike take join requests only while the
        // leader has "looking for members" switched on. An approved team
        // keeps taking members (up to max_members) while registration is
        // open, but only if the leader wants more people.
        if ($this->isApproved()) {
            return (bool) $this->is_recruiting;
        }

        return $this->isEditable() && $this->is_recruiting;
    }

    /**
     * An approved team that fell under the competition's minimum size.
     * It stays approved, but the leader must add members before
     * registration closes or the team is cancelled.
     */
    public function isBelowMinimum(?int $memberCount = null): bool
    {
        if (! $this->isApproved() || ! $this->isOpen()) {
            return false;
        }

        $minimum = $this->event?->competition?->min_team_size ?? 1;

        return ($memberCount ?? $this->approvedMembersCount()) < $minimum;
    }

    /**
     * The roster is edited freely only while the team is a draft (before it
     * is submitted). An approved team keeps taking members, see
     * canAcceptNewMember(). A rejected team is final.
     */
    public function isEditable(): bool
    {
        return $this->submission_status === self::SUBMISSION_DRAFT;
    }

    public function isRejected(): bool
    {
        return $this->submission_status === self::SUBMISSION_REJECTED;
    }

    public function isSubmitted(): bool
    {
        return $this->submission_status === self::SUBMISSION_SUBMITTED;
    }

    public function isApproved(): bool
    {
        return $this->submission_status === self::SUBMISSION_APPROVED;
    }

    /**
     * Whether the given user is this team's leader (creator).
     * Used to authorize leader-only actions (approve/reject/kick).
     */
    public function isLedBy(User|int $user): bool
    {
        $userId = $user instanceof User ? $user->id : $user;

        return $this->created_by === $userId;
    }

    /**
     * Whether the given user already has a pending or approved
     * membership row — used to block duplicate join requests.
     */
    public function hasMember(User|int $user): bool
    {
        $userId = $user instanceof User ? $user->id : $user;

        return $this->members()
            ->where('user_id', $userId)
            ->whereIn('status', [TeamMember::STATUS_PENDING, TeamMember::STATUS_APPROVED])
            ->exists();
    }

    // ── Scopes ────────────────────────────────────────────────
    public function scopeRecruiting(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_OPEN)
            ->where(function (Builder $q) {
                // Drafts that are looking for members...
                $q->where(function (Builder $q) {
                    $q->where('is_recruiting', true)
                        ->where('submission_status', self::SUBMISSION_DRAFT);
                })
                // ...and approved teams that still have room AND whose
                // leader switched "looking for members" on. Teams under
                // review or rejected never show up here.
                ->orWhere(function (Builder $q) {
                    $q->where('submission_status', self::SUBMISSION_APPROVED)
                        ->where('is_recruiting', true)
                        ->whereRaw(
                            '(select count(*) from team_members where team_members.team_id = teams.id and team_members.status = ?) < teams.max_members',
                            [TeamMember::STATUS_APPROVED]
                        );
                });
            });
    }

    public function scopeOpen(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_OPEN);
    }
}