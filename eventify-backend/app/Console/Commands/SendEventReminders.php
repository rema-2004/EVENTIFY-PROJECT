<?php

namespace App\Console\Commands;

use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\User;
use App\Notifications\PlatformNotification;
use Illuminate\Console\Command;
use Illuminate\Notifications\DatabaseNotification;

/**
 * Tells the students whose registration was accepted that the event
 * starts within 24 hours. Said once per student and event.
 */
class SendEventReminders extends Command
{
    protected $signature = 'notifications:event-reminders';

    protected $description = 'Remind accepted students of events that start within 24 hours';

    private const KIND = 'event_reminder';

    public function handle(): int
    {
        $events = Event::published()
            ->where('start_date', '>', now())
            ->where('start_date', '<=', now()->addDay())
            ->with('organization')
            ->get();

        $sent = 0;

        foreach ($events as $event) {
            $alreadyTold = DatabaseNotification::where('type', PlatformNotification::class)
                ->where('notifiable_type', (new User)->getMorphClass())
                ->where('data->kind', self::KIND)
                ->where('data->event_id', $event->id)
                ->pluck('notifiable_id');

            $students = User::whereIn(
                'id',
                EventRegistration::where('event_id', $event->id)
                    ->where('status', EventRegistration::STATUS_CONFIRMED)
                    ->pluck('user_id')
            )
                ->whereNotIn('id', $alreadyTold)
                ->where('role', User::ROLE_USER)
                ->where('status', User::STATUS_ACTIVE)
                ->whereNull('deletion_scheduled_at')
                ->get();

            $when = $event->start_date->format('Y-m-d H:i');

            foreach ($students as $student) {
                PlatformNotification::send(
                    $student,
                    self::KIND,
                    "\"{$event->title}\" starts soon: {$when}" . ($event->location ? " at {$event->location}." : '.'),
                    PlatformNotification::context($event) + [
                        'start_date' => $event->start_date->toIso8601String(),
                        'location' => $event->location,
                    ],
                );

                $sent++;
            }
        }

        $this->info("Event reminders sent: {$sent}.");

        return self::SUCCESS;
    }
}