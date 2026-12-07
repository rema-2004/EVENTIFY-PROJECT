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