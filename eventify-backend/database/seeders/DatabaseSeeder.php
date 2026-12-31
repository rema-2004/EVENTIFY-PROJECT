<?php

namespace Database\Seeders;

use Database\Seeders\Dataset\DatasetSeeder;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     *
     * The unified Dataset (used by the whole team for testing and demos)
     * lives under Database\Seeders\Dataset\DatasetSeeder.
     *
     * Old seeders (EventSeeder, ProfileDataSeeder, SavedOpportunitySeeder,
     * NotificationSeeder, AiSeedSeeder, DemoSeeder) are kept in this folder
     * as reference / for tests, but are no longer invoked from here.
     */
    public function run(): void
    {
        // Safety net: don't wipe/seed a production database accidentally.
        if (! app()->environment(['local', 'testing'])) {
            $this->command?->warn('DatabaseSeeder skipped — current environment is not local/testing.');

            return;
        }

        $this->call(DatasetSeeder::class);
    }
}