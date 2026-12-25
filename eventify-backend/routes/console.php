<?php

use App\Models\AiConversation;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Cancel teams that did not complete their members before the deadline.
Schedule::command('teams:cancel-incomplete')
    ->hourly()
    ->withoutOverlapping();

// Close pending reviews (registrations / submitted teams) for events that
// have already started — they can no longer be reviewed by the organization.
Schedule::command('reviews:close-missed')
    ->hourly()
    ->withoutOverlapping();

// Permanently remove accounts whose 14-day deletion period is over.
Schedule::command('accounts:purge-deleted')
    ->daily()
    ->withoutOverlapping();

// Remind the admins of events still waiting for review whose registration
// opens within 24 hours (once per event).
Schedule::command('notifications:review-reminders')
    ->hourly()
    ->withoutOverlapping();

// Remind accepted students that an event starts within 24 hours (once each).
Schedule::command('notifications:event-reminders')
    ->hourly()
    ->withoutOverlapping();

// Delete Rafeeq conversations inactive for 30+ days since their last interaction.
Schedule::call(fn () => AiConversation::pruneInactive())
    ->daily()
    ->name('ai:prune-inactive-conversations')
    ->withoutOverlapping();