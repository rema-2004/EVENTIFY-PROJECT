<?php

namespace App\Support;

use App\Models\EventRegistration;
use App\Models\Team;
use App\Models\TeamMember;
use App\Notifications\PlatformNotification;
use Illuminate\Support\Facades\DB;

/**
 * Cancels approved teams that are still under the competition's minimum
 * size once registration has closed: nobody can be added any more, so the
 * team cannot take part. Safe to run any number of times.
 */
class IncompleteTeams
{
    /**
     * @return int how many teams were cancelled
     */
    public static function cancelAll(): int
    {
        $cancelled = 0;

        Team::query()
            ->where('submission_status', Team::SUBMISSION_APPROVED)
            ->where('status', Team::STATUS_OPEN)
            // Only events whose registration may have closed by now.
            ->whereHas('event', function ($q) {
                $q->where(function ($q) {
                    $q->where('registration_deadline', '<=', now())
                        ->orWhere(function ($q) {
                            $q->whereNull('registration_deadline')->where('start_date', '<=', now());
                        });
                });
            })
            ->with('event.competition')
            ->orderBy('id')
            ->each(function (Team $team) use (&$cancelled) {
                if ($team->event?->registrationStatus() === \App\Models\Event::REGISTRATION_CLOSED
                    && $team->isBelowMinimum()
                    && self::cancel($team)) {
                    $cancelled++;
                }
            });

        return $cancelled;
    }

    private static function cancel(Team $team): bool
    {
        $event = $team->event;

        $members = DB::transaction(function () use ($team) {
            $locked = Team::whereKey($team->id)->lockForUpdate()->first();

            // Another run (or a person) may have handled it already.
            if (! $locked || $locked->status !== Team::STATUS_OPEN || ! $locked->isApproved()) {
                return null;
            }

            $users = $locked->approvedMembers()->with('user')->get()->pluck('user')->filter();

            // The team is closed, not rejected: nobody did anything wrong.
            $locked->update(['status' => Team::STATUS_CLOSED, 'reserved_seats' => 0, 'is_recruiting' => false]);

            EventRegistration::where('team_id', $locked->id)
                ->whereIn('status', [EventRegistration::STATUS_PENDING, EventRegistration::STATUS_CONFIRMED])
                ->update(['status' => EventRegistration::STATUS_CANCELLED]);

            $locked->pendingRequests()->update([
                'status' => TeamMember::STATUS_LEFT,
                'responded_at' => now(),
            ]);

            return $users;
        });

        if ($members === null) {
            return false;
        }

        $data = PlatformNotification::context($event, $team);
        $message = "The team \"{$team->name}\" was cancelled because it did not reach the minimum size before registration closed for \"{$event->title}\".";

        foreach ($members as $user) {
            PlatformNotification::send($user, 'team_cancelled', $message, $data);
        }

        PlatformNotification::send($event->organization, 'team_cancelled', $message, $data);

        return true;
    }
}