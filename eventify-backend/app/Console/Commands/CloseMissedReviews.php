<?php

namespace App\Console\Commands;

use App\Support\MissedReviews;
use Illuminate\Console\Command;

class CloseMissedReviews extends Command
{
    protected $signature = 'reviews:close-missed';

    protected $description = 'Close pending registrations and submitted teams for events that have already started';

    public function handle(): int
    {
        $closed = MissedReviews::closeAll();

        $this->info("Closed {$closed} missed review(s).");

        return self::SUCCESS;
    }
}