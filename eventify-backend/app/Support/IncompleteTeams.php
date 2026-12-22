<?php

namespace App\Support;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Team;
use App\Models\TeamInvitation;
use App\Models\TeamMember;
use App\Notifications\PlatformNotification;
use Illuminate\Support\Facades\DB;

/**
 * Closes teams that can no longer take part once registration has closed:
 * - approved teams still under the competition's minimum size;
 * - draft teams that were never submitted;
 * - submitted teams the organization never reviewed before the deadline.
 *
 * Nobody can be added any more, so these teams cannot compete; their
 * members' registrations are cancelled and everyone involved is told why.
 * Safe to run any number of times.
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
            ->where('status', Team::STATUS_OPEN)
            ->whereIn('submission_status', [
                Team::SUBMISSION_DRAFT,
                Team::SUBMISSION_SUBMITTED,
                Team::SUBMISSION_APPROVED,
            ])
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
                if ($team->event?->registrationStatus() !== Event::REGISTRATION_CLOSED) {
                    return;
                }

                $shouldCancel = match ($team->submission_status) {
                    Team::SUBMISSION_APPROVED => $team->isBelowMinimum(),
                    Team::SUBMISSION_DRAFT, Team::SUBMISSION_SUBMITTED => true,
                    default => false,
                };

                if ($shouldCancel && self::cancel($team)) {
                    $cancelled++;
                }
            });

        return $cancelled;
    }

    private static function cancel(Team $team): bool
    {
        $event = $team->event;

        $result = DB::transaction(function () use ($team) {
            $locked = Team::whereKey($team->id)->lockForUpdate()->first();

            if (! $locked || $locked->status !== Team::STATUS_OPEN) {
                return null;
            }

            $cancellable = match ($locked->submission_status) {
                Team::SUBMISSION_APPROVED => $locked->isBelowMinimum(),
                Team::SUBMISSION_DRAFT, Team::SUBMISSION_SUBMITTED => true,
                default => false,
            };

            if (! $cancellable) {
                return null;
            }

            $reason = $locked->submission_status;
            $members = $locked->approvedMembers()->with('user')->get()->pluck('user')->filter();

            // The team is closed, not rejected: nobody did anything wrong.
            $locked->update(['status' => Team::STATUS_CLOSED, 'reserved_seats' => 0, 'is_recruiting' => false]);

            EventRegistration::where('team_id', $locked->id)
                ->whereIn('status', [EventRegistration::STATUS_PENDING, EventRegistration::STATUS_CONFIRMED])
                ->update(['status' => EventRegistration::STATUS_CANCELLED]);

            $locked->pendingRequests()->update([
                'status' => TeamMember::STATUS_LEFT,
                'responded_at' => now(),
            ]);

            // Pending invitations can no longer be accepted either.
            $locked->pendingInvitations()->update([
                'status' => TeamInvitation::STATUS_CANCELLED,
                'responded_at' => now(),
            ]);

            return ['reason' => $reason, 'members' => $members];
        });

        if ($result === null) {
            return false;
        }

        $message = match ($result['reason']) {
            Team::SUBMISSION_DRAFT => "The team \"{$team->name}\" was cancelled because it was never submitted before registration closed for \"{$event->title}\".",
            Team::SUBMISSION_SUBMITTED => "The team \"{$team->name}\" was cancelled because it was not reviewed before registration closed for \"{$event->title}\".",
            default => "The team \"{$team->name}\" was cancelled because it did not reach the minimum size before registration closed for \"{$event->title}\".",
        };

        $data = PlatformNotification::context($event, $team);

        foreach ($result['members'] as $user) {
            PlatformNotification::send($user, 'team_cancelled', $message, $data);
        }

        PlatformNotification::send($event->organization, 'team_cancelled', $message, $data);

        return true;
    }
}