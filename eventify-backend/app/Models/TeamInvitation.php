<?php

namespace App\Models;

use App\Notifications\PlatformNotification;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;

class TeamInvitation extends Model
{
    public const STATUS_PENDING = 'pending';
    public const STATUS_ACCEPTED = 'accepted';
    public const STATUS_REJECTED = 'rejected';
    public const STATUS_CANCELLED = 'cancelled';

    protected $fillable = [
        'team_id',
        'invited_user_id',
        'invited_by',
        'status',
        'responded_at',
    ];

    protected function casts(): array
    {
        return [
            'responded_at' => 'datetime',
        ];
    }

    public function team(): BelongsTo
    {
        return $this->belongsTo(Team::class);
    }

    public function invitee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'invited_user_id');
    }

    public function inviter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'invited_by');
    }

    public function isPending(): bool
    {
        return $this->status === self::STATUS_PENDING;
    }

    /**
     * Cancels every pending invitation to this user for the given event,
     * so the invitations do not keep holding seats in teams the user is
     * not going to join. Called after the user gets an active
     * registration (accepted an invitation, got approved for a join
     * request, or created their own team).
     *
     * The leaders of the affected teams are told, and the user too.
     * Returns the number of cancelled invitations.
     */
    public static function cancelPendingForEvent(User $user, int $eventId, string $joinedAction = 'joined a team'): int
    {
        $invitations = static::query()
            ->where('invited_user_id', $user->id)
            ->where('status', self::STATUS_PENDING)
            ->whereHas('team', fn ($query) => $query->where('event_id', $eventId))
            ->with(['team.leader', 'team.event'])
            ->get();

        if ($invitations->isEmpty()) {
            return 0;
        }

        DB::transaction(function () use ($invitations) {
            foreach ($invitations as $invitation) {
                $invitation->update([
                    'status' => self::STATUS_CANCELLED,
                    'responded_at' => now(),
                ]);
            }
        });

        // Tell each team leader their invitation was auto-cancelled.
        foreach ($invitations as $invitation) {
            $team = $invitation->team;

            if (! $team || ! $team->leader) {
                continue;
            }

            PlatformNotification::send(
                $team->leader,
                'team_invitation_auto_cancelled',
                "{$user->name} {$joinedAction}, so the invitation to \"{$team->name}\" was cancelled.",
                PlatformNotification::context($team->event, $team) + ['student_name' => $user->name],
            );
        }

        // Tell the user their other invitations are gone.
        $firstTeam = $invitations->first()?->team;

        if ($firstTeam && $firstTeam->event) {
            PlatformNotification::send(
                $user,
                'team_invitation_auto_cancelled',
                "Your other pending invitations for \"{$firstTeam->event->title}\" were cancelled because you {$joinedAction}.",
                PlatformNotification::context($firstTeam->event) + ['cancelled_count' => $invitations->count()],
            );
        }

        return $invitations->count();
    }
}