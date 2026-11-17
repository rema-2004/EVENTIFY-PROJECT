<?php

namespace App\Console\Commands;

use App\Support\IncompleteTeams;
use Illuminate\Console\Command;

class CancelIncompleteTeams extends Command
{
    protected $signature = 'teams:cancel-incomplete';

    protected $description = 'Cancel approved teams that are under the minimum size after registration closed';

    public function handle(): int
    {
        $count = IncompleteTeams::cancelAll();

        $this->info("Cancelled {$count} incomplete team(s).");

        return self::SUCCESS;
    }
}