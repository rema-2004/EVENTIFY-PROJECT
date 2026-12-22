<?php

namespace App\Support;

use App\Models\EventRegistration;
use App\Models\Team;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Notifications\PlatformNotification;
use Illuminate\Support\Facades\DB;

/**
 * Closes reviews that can no longer happen because the event has started:
 * - pending individual registrations never reviewed by the organization;
 * - submitted teams never reviewed by the organization.
 *
 * Safe to run any number of times.
 */
class MissedReviews
{
    public static function closeAll(): int
    {
        return self::closePendingRegistrations() + self::closeSubmittedTeams();
    }

    private static function closePendingRegistrations(): int
    {
        $closed = 0;

        EventRegistration::query()
            ->where('status', EventRegistration::STATUS_PENDING)
            ->whereNull('team_id')
            ->whereHas('event', fn ($q) => $q->where('start_date', '<=', now()))
            ->with(['event', 'user'])
            ->orderBy('id')
            ->each(function (EventRegistration $registration) use (&$closed) {
                $event = $registration->event;
                $user = $registration->user;

                if (! $event || ! $user) {
                    return;
                }

                $registration->update(['status' => EventRegistration::STATUS_CANCELLED]);

                PlatformNotification::send(
                    $user,
                    'registration_expired',
                    "Your registration for \"{$event->title}\" was cancelled because the event has already started and the organization did not review it in time.",
                    PlatformNotification::context($event),
                );

                $closed++;
            });

        return $closed;
    }

    private static function closeSubmittedTeams(): int
    {
        $closed = 0;

        Team::query()
            ->where('submission_status', Team::SUBMISSION_SUBMITTED)
            ->where('status', Team::STATUS_OPEN)
            ->whereHas('event', fn ($q) => $q->where('start_date', '<=', now()))
            ->with(['event'])
            ->orderBy('id')
            ->each(function (Team $team) use (&$closed) {
                if (self::closeTeam($team)) {
                    $closed++;
                }
            });

        return $closed;
    }

    private static function closeTeam(Team $team): bool
    {
        $event = $team->event;

        $members = DB::transaction(function () use ($team) {
            $locked = Team::whereKey($team->id)->lockForUpdate()->first();

            if (! $locked
                || $locked->status !== Team::STATUS_OPEN
                || $locked->submission_status !== Team::SUBMISSION_SUBMITTED) {
                return null;
            }

            $users = $locked->approvedMembers()->with('user')->get()->pluck('user')->filter();

            $locked->update([
                'status' => Team::STATUS_CLOSED,
                'reserved_seats' => 0,
                'is_recruiting' => false,
            ]);

            EventRegistration::where('team_id', $locked->id)
                ->whereIn('status', [EventRegistration::STATUS_PENDING, EventRegistration::STATUS_CONFIRMED])
                ->update(['status' => EventRegistration::STATUS_CANCELLED]);

            $locked->pendingRequests()->update([
                'status' => TeamMember::STATUS_LEFT,
                'responded_at' => now(),
            ]);

            $locked->pendingInvitations()->update([
                'status' => TeamInvitation::STATUS_CANCELLED,
                'responded_at' => now(),
            ]);

            return $users;
        });

        if ($members === null) {
            return false;
        }

        $message = "The team \"{$team->name}\" was cancelled because the event has already started and the organization did not review it in time.";
        $data = PlatformNotification::context($event, $team);

        foreach ($members as $user) {
            PlatformNotification::send($user, 'team_cancelled', $message, $data);
        }

        PlatformNotification::send($event->organization, 'team_cancelled', $message, $data);

        return true;
    }
}