<?php

namespace Database\Seeders\Dataset;

use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Individual registrations across published events — complements TeamSeeder
 * (which already registered the 35 team members for their competition teams).
 *
 * insertOrIgnore handles overlap with team-event registrations
 * (unique key: event_id + user_id).
 *
 * Status spread:
 *  - Workshops/Events/Courses: ~90% confirmed, ~10% cancelled
 *  - Competitions (solo): ~55% pending, ~30% confirmed, ~10% rejected, ~5% cancelled
 *
 * registered_at reflects the event being upcoming (5 days ago) vs. past (75 days ago).
 */
class RegistrationSeeder extends Seeder
{
    private Carbon $now;
    private array $studentIds = [];

    public function run(): void
    {
        $this->now = now();

        $this->studentIds = DB::table('users')
            ->where('role', 'user')
            ->where('status', 'active')
            ->orderBy('id')
            ->pluck('id')
            ->all();

        if (empty($this->studentIds)) {
            throw new \RuntimeException('RegistrationSeeder needs active students. Run UserSeeder first.');
        }

        $events = DB::table('events')
            ->where('status', 'published')
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->get(['id', 'type', 'slug', 'start_date'])
            ->all();

        $studentCount = count($this->studentIds);
        $seq = 0;

        foreach ($events as $event) {
            $isCompetition = $event->type === 'competition';
            $perEvent = $isCompetition ? 3 : 2;

            $startDate = $event->start_date ? Carbon::parse($event->start_date) : $this->now;
            $registeredAt = $startDate->isPast()
                ? $this->now->copy()->subDays(75)
                : $this->now->copy()->subDays(5);

            for ($i = 0; $i < $perEvent; $i++) {
                $seq++;
                $studentId = $this->studentIds[($seq * 7) % $studentCount];
                $status = $this->statusFor($isCompetition, $seq);

                DB::table('event_registrations')->insertOrIgnore([
                    'event_id' => $event->id,
                    'user_id' => $studentId,
                    'team_id' => null,
                    'status' => $status,
                    'rejection_reason' => $status === 'rejected'
                        ? 'لم يستوفِ المتقدم شروط التسجيل في هذه الفعالية.'
                        : null,
                    'rejection_count' => $status === 'rejected' ? 1 : 0,
                    'reviewed_at' => in_array($status, ['confirmed', 'rejected'], true)
                        ? $registeredAt->copy()->addHours(6)
                        : null,
                    'registered_at' => $registeredAt,
                    'created_at' => $registeredAt,
                    'updated_at' => $this->now,
                ]);
            }
        }
    }

    private function statusFor(bool $isCompetition, int $seq): string
    {
        if ($isCompetition) {
            $mod = $seq % 20;
            if ($mod === 0) {
                return 'cancelled';
            }
            if ($mod < 3) {
                return 'rejected';
            }
            if ($mod < 9) {
                return 'confirmed';
            }

            return 'pending';
        }

        return ($seq % 10 === 0) ? 'cancelled' : 'confirmed';
    }
}