<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Log;

/**
 * One in-app notification type for the whole platform. The "kind" tells
 * the front end what happened (registration_approved, team_rejected...),
 * "message" is ready to show, and "extra" carries ids for links.
 *
 * Stored in the notifications table (database channel only).
 */
class PlatformNotification extends Notification
{
    /** The most notifications one account keeps; the oldest go first. */
    public const MAX_PER_ACCOUNT = 70;

    /**
     * @param  array<string, mixed>  $extra
     */
    public function __construct(
        public string $kind,
        public string $message,
        public array $extra = [],
    ) {
    }

    /**
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        return array_merge(['kind' => $this->kind, 'message' => $this->message], $this->extra);
    }

    /**
     * The names and ids every notification carries, so the front end can
     * build its own sentence from separate fields instead of parsing
     * "message": event_title, organization_name, team_name and the ids.
     *
     * @return array<string, mixed>
     */
    public static function context(?\App\Models\Event $event, ?\App\Models\Team $team = null): array
    {
        $data = [];

        if ($event) {
            $data += [
                'event_id' => $event->id,
                'event_slug' => $event->slug,
                'event_title' => $event->title,
                'organization_name' => $event->organization?->name,
            ];
        }

        if ($team) {
            $data += ['team_id' => $team->id, 'team_name' => $team->name];
        }

        return $data;
    }

    /**
     * Tells every active admin about something that waits for them (a
     * verification request, an event to review). Never throws.
     *
     * @param  array<string, mixed>  $extra
     */
    public static function sendToAdmins(string $kind, string $message, array $extra = []): void
    {
        try {
            foreach (User::admins()->active()->get() as $admin) {
                self::send($admin, $kind, $message, $extra);
            }
        } catch (\Throwable $e) {
            Log::warning('Admin notification failed', ['kind' => $kind, 'error' => $e->getMessage()]);
        }
    }

    /**
     * Sends a notification without ever breaking the action that caused
     * it: a failed notification is logged, not thrown at the user.
     *
     * @param  array<string, mixed>  $extra
     */
    public static function send(?object $notifiable, string $kind, string $message, array $extra = []): void
    {
        if (! $notifiable) {
            return;
        }

        try {
            $notifiable->notify(new self($kind, $message, $extra));

            self::trim($notifiable);
        } catch (\Throwable $e) {
            Log::warning('Notification failed', ['kind' => $kind, 'error' => $e->getMessage()]);
        }
    }

    /**
     * Keeps an account at MAX_PER_ACCOUNT notifications: whatever is over
     * the limit is deleted, oldest first (read or not).
     */
    private static function trim(object $notifiable): void
    {
        $mine = fn () => DatabaseNotification::query()
            ->where('notifiable_type', $notifiable->getMorphClass())
            ->where('notifiable_id', $notifiable->getKey());

        $excess = $mine()->count() - self::MAX_PER_ACCOUNT;

        if ($excess <= 0) {
            return;
        }

        $oldest = $mine()->orderBy('created_at')->orderBy('id')->limit($excess)->pluck('id');

        DatabaseNotification::whereIn('id', $oldest)->delete();
    }
}