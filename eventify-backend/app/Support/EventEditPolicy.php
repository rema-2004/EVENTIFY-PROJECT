<?php

namespace App\Support;

use App\Models\Competition;
use App\Models\Event;
use App\Models\EventRegistration;
use Illuminate\Support\Carbon;

/**
 * What an organization may change on one of its events, depending on the
 * event's state and on whether students have already registered.
 *
 *  - draft / pending_review / rejected: every field is open.
 *    (A rejected event goes back to review when it is saved.)
 *  - published, nobody registered yet: every field is open, and the event
 *    keeps its status (no new review).
 *  - published, with registrations: some fields are locked to protect the
 *    people who registered (see describe()).
 *  - ended / completed / cancelled: nothing can be edited.
 */
final class EventEditPolicy
{
    /** Registrations that count as "someone applied". */
    private const ACTIVE = [EventRegistration::STATUS_PENDING, EventRegistration::STATUS_CONFIRMED];

    private const LOCKED_MESSAGE = 'This field is locked because students have already registered.';

    /**
     * The description sent to the frontend, so it can show the same locks
     * without working them out again.
     *
     * @return array{can_edit: bool, reason: ?string, resubmits_for_review: bool, has_registrations: bool, min_capacity: int, locked_fields: list<string>, extend_only_fields: list<string>, no_delay_fields: list<string>}
     */
    public static function describe(Event $event): array
    {
        $blocked = self::blockedReason($event);

        if ($blocked !== null) {
            return [
                'can_edit' => false,
                'reason' => $blocked,
                'resubmits_for_review' => false,
                'has_registrations' => false,
                'min_capacity' => 0,
                'locked_fields' => [],
                'extend_only_fields' => [],
                'no_delay_fields' => [],
            ];
        }

        $hasRegistrations = self::lockedByRegistrations($event);
        $locked = [];
        $extendOnly = [];
        $noDelay = [];

        if ($hasRegistrations) {
            // With people registered, the event keeps its name, its kind and
            // its start date. The end date and the registration deadline can
            // only be pushed later.
            $locked = ['title', 'type', 'start_date'];

            $extendOnly = ['end_date', 'registration_deadline'];

            // Registration may open earlier, never later, once people applied.
            $noDelay = ['registration_start_date'];

            if ($event->isCompetition()) {
                array_push($locked, 'participation_type', 'min_team_size', 'max_team_size');
            }
        }

        return [
            'can_edit' => true,
            'reason' => null,
            'resubmits_for_review' => $event->status === Event::STATUS_REJECTED,
            'has_registrations' => $hasRegistrations,
            // The capacity cannot go below this many accepted people plus the
            // seats approved teams keep for a replacement.
            'min_capacity' => $event->confirmedCount() + $event->reservedSeatsCount(),
            'locked_fields' => $locked,
            'extend_only_fields' => $extendOnly,
            'no_delay_fields' => $noDelay,
        ];
    }

    /**
     * A message when the event cannot be edited at all, otherwise null.
     */
    public static function blockedReason(Event $event): ?string
    {
        if (in_array($event->status, [Event::STATUS_CANCELLED, Event::STATUS_COMPLETED], true)) {
            return 'This event is closed and can no longer be edited.';
        }

        if ($event->displayStatus() === Event::DISPLAY_ENDED) {
            return 'This event has ended and can no longer be edited.';
        }

        return null;
    }

    /**
     * The changes in $input that the rules do not allow, as
     * field => message (empty when everything is fine).
     * A locked field sent with the value it already has is accepted, because
     * the edit form sends every field back, changed or not.
     *
     * @param  array<string, mixed>  $input  validated request data
     * @return array<string, string>
     */
    public static function violations(Event $event, array $input): array
    {
        $policy = self::describe($event);
        $errors = [];

        foreach ($policy['locked_fields'] as $field) {
            if (array_key_exists($field, $input) && ! self::sameValue($event, $field, $input[$field])) {
                $errors[$field] = self::LOCKED_MESSAGE;
            }
        }

        foreach ($policy['extend_only_fields'] as $field) {
            if (! array_key_exists($field, $input) || $input[$field] === null || $event->{$field} === null) {
                continue; // removing a deadline only widens registration
            }

            if (self::isEarlier($input[$field], $event->{$field})) {
                $errors[$field] = $field === 'end_date'
                    ? 'The end date can only be extended, not shortened.'
                    : 'The registration deadline can only be extended, not shortened.';
            }
        }

        foreach ($policy['no_delay_fields'] as $field) {
            if (! array_key_exists($field, $input) || $event->{$field} === null) {
                continue;
            }

            // Removing the date would reopen the window for everyone, so
            // it is refused here too, whatever the request rules say.
            if ($input[$field] === null) {
                $errors[$field] = 'The registration start date cannot be removed because students have already registered.';

                continue;
            }

            if (self::isLater($input[$field], $event->{$field})) {
                $errors[$field] = 'The registration start date cannot be moved later because students have already registered.';
            }
        }

        // The capacity can change freely, but never below the number of
        // people already accepted.
        if (isset($input['capacity'])) {
            $accepted = $event->confirmedCount() + $event->reservedSeatsCount();

            if ((int) $input['capacity'] < $accepted) {
                $errors['capacity'] = "The capacity cannot be lower than the number of accepted participants and seats kept by approved teams ({$accepted}).";
            }
        }

        return $errors;
    }

    /**
     * True when students have registered on a published event, so the
     * protected fields apply.
     */
    private static function lockedByRegistrations(Event $event): bool
    {
        if (! $event->isPublished()) {
            return false;
        }

        return self::activeRegistrations($event) > 0;
    }

    public static function activeRegistrations(Event $event): int
    {
        // The list endpoint loads this count once for all events.
        if (array_key_exists('active_registrations_count', $event->getAttributes())) {
            return (int) $event->getAttribute('active_registrations_count');
        }

        return $event->registrations()->whereIn('status', self::ACTIVE)->count();
    }

    private static function sameValue(Event $event, string $field, mixed $new): bool
    {
        $competition = $event->competition;

        return match ($field) {
            'title' => trim((string) $new) === trim((string) $event->title),
            'type' => (string) $new === (string) $event->type,
            'start_date' => $new !== null && $event->start_date !== null
                && self::sameMoment($new, $event->start_date),
            // Older competitions have no stored type: that means "both".
            'participation_type' => (string) $new === (string) ($competition?->participation_type ?? Competition::PARTICIPATION_BOTH),
            'min_team_size' => self::sameNumber($new, $competition?->min_team_size),
            'max_team_size' => self::sameNumber($new, $competition?->max_team_size),
            default => false,
        };
    }

    /**
     * True when $sent is a time before $stored. A plain date ("2027-01-10")
     * is compared by day; a value with a time is compared to the second.
     */
    private static function isEarlier(mixed $sent, Carbon $stored): bool
    {
        $sentAt = Carbon::parse($sent);

        return self::hasTime($sent)
            ? $sentAt->lt($stored)
            : $sentAt->toDateString() < $stored->toDateString();
    }

    private static function isLater(mixed $sent, Carbon $stored): bool
    {
        $sentAt = Carbon::parse($sent);

        return self::hasTime($sent)
            ? $sentAt->gt($stored)
            : $sentAt->toDateString() > $stored->toDateString();
    }

    private static function sameMoment(mixed $sent, Carbon $stored): bool
    {
        $sentAt = Carbon::parse($sent);

        return self::hasTime($sent)
            ? $sentAt->equalTo($stored)
            : $sentAt->toDateString() === $stored->toDateString();
    }

    private static function hasTime(mixed $value): bool
    {
        return ! preg_match('/^\d{4}-\d{2}-\d{2}$/', trim((string) $value));
    }

    private static function sameNumber(mixed $new, mixed $stored): bool
    {
        $new = ($new === null || $new === '') ? null : (int) $new;
        $stored = ($stored === null || $stored === '') ? null : (int) $stored;

        return $new === $stored;
    }
}