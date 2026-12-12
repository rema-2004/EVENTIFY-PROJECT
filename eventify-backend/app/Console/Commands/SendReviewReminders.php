<?php

namespace App\Console\Commands;

use App\Models\Event;
use App\Notifications\PlatformNotification;
use Illuminate\Console\Command;
use Illuminate\Notifications\DatabaseNotification;

/**
 * Reminds the admins of an event that still waits for review while its
 * registration is about to open (within 24 hours). Said once per event.
 */
class SendReviewReminders extends Command
{
    protected $signature = 'notifications:review-reminders';

    protected $description = 'Remind the admins of events waiting for review whose registration opens within 24 hours';

    private const KIND = 'event_review_reminder';

    public function handle(): int
    {
        $events = Event::pendingReview()
            ->whereNotNull('registration_start_date')
            ->where('registration_start_date', '>', now())
            ->where('registration_start_date', '<=', now()->addDay())
            ->with('organization')
            ->get();

        $sent = 0;

        foreach ($events as $event) {
            if ($this->alreadyReminded($event)) {
                continue;
            }

            $opens = $event->registration_start_date->format('Y-m-d H:i');

            PlatformNotification::sendToAdmins(
                self::KIND,
                "\"{$event->title}\" is still waiting for review and its registration opens on {$opens}.",
                PlatformNotification::context($event) + [
                    'registration_start_date' => $event->registration_start_date->toIso8601String(),
                ],
            );

            $sent++;
        }

        $this->info("Review reminders sent for {$sent} event(s).");

        return self::SUCCESS;
    }

    private function alreadyReminded(Event $event): bool
    {
        return DatabaseNotification::where('type', PlatformNotification::class)
            ->where('data->kind', self::KIND)
            ->where('data->event_id', $event->id)
            ->exists();
    }
}