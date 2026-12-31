<?php

namespace Database\Seeders\Dataset;

use Illuminate\Database\Seeder;

/**
 * Master Dataset seeder. Runs every dataset seeder in the right order so
 * foreign keys resolve cleanly.
 *
 * Order rationale:
 *  1-3.  Skill, User, Organization   — no dependencies
 *  4.    Event                       — needs approved organizations
 *  5.    Team                        — needs events + users
 *  6.    Registration                — needs events + users + teams
 *  7.    Content                     — needs orgs + events + students (creates posts)
 *  8.    ImageAsset                  — needs users + orgs + events + posts to exist
 *  9.    Notification                — needs everything above
 *  10.   AuditLog                    — needs everything above
 *  11.   Ai                          — needs users + ai_provider_configs
 */
class DatasetSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            SkillSeeder::class,
            UserSeeder::class,
            OrganizationSeeder::class,
            EventSeeder::class,
            TeamSeeder::class,
            RegistrationSeeder::class,
            ContentSeeder::class,
            ImageAssetSeeder::class,
            NotificationSeeder::class,
            AuditLogSeeder::class,
            AiSeeder::class,
        ]);
    }
}