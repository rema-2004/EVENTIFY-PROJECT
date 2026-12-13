<?php

namespace App\Support;

use App\Models\EventRegistration;
use App\Models\Team;
use App\Models\TeamMember;
use App\Models\User;
use App\Notifications\PlatformNotification;

/**
 * Takes a student out of everything active, the same way for an admin
 * deleting the account and for a student deleting their own:
 * - every session is signed out;
 * - active registrations in events that have not ended are cancelled
 *   (finished events keep their history);
 * - team seats are released. A team leader hands the team to the member
 *   who has been in it the longest; a team with nobody left stops
 *   recruiting and its pending requests are declined.
 *
 * Call release() inside a DB transaction (it locks team rows), and
 * notifyNewLeaders() after the transaction has committed.
 */
class AccountRelease
{
    /**
     * @return array<int, array{0: User, 1: int}> new leaders with their team id
     */
    public static function release(User $user): array
    {
        $newLeaders = [];

        $user->tokens()->delete();

        $registrations = EventRegistration::where('user_id', $user->id)
            ->whereIn('status', [EventRegistration::STATUS_PENDING, EventRegistration::STATUS_CONFIRMED])
            ->whereHas('event', fn ($q) => $q->where(
                fn ($e) => $e->whereNull('end_date')->orWhere('end_date', '>=', now())
            ))
            ->get();

        foreach ($registrations as $registration) {
            if ($registration->team_id) {
                $successor = self::releaseTeamSeat($registration->team_id, $user);

                if ($successor) {
                    $newLeaders[] = [$successor, $registration->team_id];
                }
            }

            $registration->update(['status' => EventRegistration::STATUS_CANCELLED]);
        }

        return $newLeaders;
    }

    /**
     * @param  array<int, array{0: User, 1: int}>  $newLeaders
     */
    public static function notifyNewLeaders(array $newLeaders): void
    {
        foreach ($newLeaders as [$leader, $teamId]) {
            $team = Team::with('event.organization')->find($teamId);

            // Same fields as when a leader hands the team over by hand.
            PlatformNotification::send(
                $leader,
                'team_leader_changed',
                'You are now the leader of the team "' . ($team?->name ?? '') . '".',
                PlatformNotification::context($team?->event, $team) + ['team_id' => $teamId, 'event_id' => $team?->event_id],
            );
        }
    }

    /**
     * Takes the user out of a team. Returns the member who became the
     * leader, if the team had to change hands.
     */
    private static function releaseTeamSeat(int $teamId, User $user): ?User
    {
        $team = Team::whereKey($teamId)->lockForUpdate()->first();
        $membership = TeamMember::where('team_id', $teamId)
            ->where('user_id', $user->id)
            ->whereIn('status', [TeamMember::STATUS_PENDING, TeamMember::STATUS_APPROVED])
            ->first();

        if (! $team || ! $membership) {
            return null;
        }

        $wasLeader = $membership->isLeader();

        $membership->update(['status' => TeamMember::STATUS_LEFT, 'responded_at' => now()]);

        if (! $wasLeader) {
            return null;
        }

        $successor = TeamMember::where('team_id', $teamId)
            ->where('status', TeamMember::STATUS_APPROVED)
            ->where('user_id', '!=', $user->id)
            ->orderBy('responded_at')
            ->orderBy('id')
            ->first();

        if ($successor) {
            $successor->update(['role' => TeamMember::ROLE_LEADER]);
            $team->update(['created_by' => $successor->user_id]);

            return User::find($successor->user_id);
        }

        // Nobody left: stop recruiting and decline what is waiting.
        $team->update(['is_recruiting' => false]);

        $waiting = TeamMember::where('team_id', $teamId)->where('status', TeamMember::STATUS_PENDING)->get();

        foreach ($waiting as $request) {
            $request->update(['status' => TeamMember::STATUS_REJECTED, 'responded_at' => now()]);

            EventRegistration::where('event_id', $team->event_id)
                ->where('user_id', $request->user_id)
                ->where('team_id', $teamId)
                ->where('status', EventRegistration::STATUS_PENDING)
                ->update(['status' => EventRegistration::STATUS_CANCELLED]);
        }

        return null;
    }
}