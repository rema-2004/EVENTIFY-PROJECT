<?php

namespace App\Support;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Team;
use App\Models\TeamInvitation;
use App\Models\User;
use App\Notifications\PlatformNotification;
use Illuminate\Support\Facades\DB;

/**
 * Deletes a PUBLISHED event the organization no longer wants. The event is
 * soft-deleted (it disappears everywhere, the rows stay), but first nothing
 * must be left pointing at it:
 * - the active registrations (pending or confirmed) are cancelled, so they
 *   leave every counter and every "my registrations" list;
 * - its teams are closed and their pending invitations cancelled;
 * - the students who were registered are told with "cancelled_event".
 */
class EventDeletion
{
    /**
     * @return int how many students were notified
     */
    public static function delete(Event $event): int
    {
        $event->loadMissing('organization');

        $studentIds = [];

        DB::transaction(function () use ($event, &$studentIds) {
            $active = EventRegistration::where('event_id', $event->id)
                ->whereIn('status', [EventRegistration::STATUS_PENDING, EventRegistration::STATUS_CONFIRMED]);

            $studentIds = (clone $active)->pluck('user_id')->unique()->values()->all();

            $active->update(['status' => EventRegistration::STATUS_CANCELLED]);

            $teamIds = Team::where('event_id', $event->id)->pluck('id');

            TeamInvitation::whereIn('team_id', $teamIds)
                ->where('status', TeamInvitation::STATUS_PENDING)
                ->update(['status' => TeamInvitation::STATUS_CANCELLED, 'responded_at' => now()]);

            Team::whereIn('id', $teamIds)
                ->where('status', Team::STATUS_OPEN)
                ->update(['status' => Team::STATUS_CLOSED, 'is_recruiting' => false]);

            $event->delete();
        });

        $organizationName = $event->organization?->name;

        foreach (User::whereIn('id', $studentIds)->get() as $student) {
            PlatformNotification::send(
                $student,
                'cancelled_event',
                "The event \"{$event->title}\" was cancelled and removed by the organizer. Your registration was cancelled.",
                [
                    'event_id' => $event->id,
                    'event_title' => $event->title,
                    'organization_name' => $organizationName,
                ],
            );
        }

        return count($studentIds);
    }
}