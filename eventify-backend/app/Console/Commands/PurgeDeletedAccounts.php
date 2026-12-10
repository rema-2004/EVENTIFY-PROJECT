<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Support\AccountDeletion;
use Illuminate\Console\Command;

class PurgeDeletedAccounts extends Command
{
    protected $signature = 'accounts:purge-deleted';

    protected $description = 'Permanently delete student accounts whose 14-day deletion period is over';

    public function handle(): int
    {
        $count = 0;

        User::whereNotNull('deletion_scheduled_at')
            ->where('deletion_scheduled_at', '<=', now())
            ->each(function (User $user) use (&$count) {
                AccountDeletion::purge($user);
                $count++;
            });

        $this->info("Deleted {$count} account(s).");

        return self::SUCCESS;
    }
}