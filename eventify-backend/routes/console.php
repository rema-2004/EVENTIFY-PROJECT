<?php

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