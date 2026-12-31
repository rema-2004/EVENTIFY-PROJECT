<?php

namespace Database\Seeders\Dataset;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * 13 teams across published competitions (8 complete: approved/submitted,
 * 3 draft/incomplete, 2 rejected).
 *
 * Respects each competition's min_team_size / max_team_size and never
 * places a team inside a solo-only competition.
 *
 * Also writes team_members and the matching event_registrations rows
 * (unique per event+user) so RegistrationSeeder can safely insertOrIgnore.
 */
class TeamSeeder extends Seeder
{
    private $now;
    private array $studentIds = [];
    private int $studentIdx = 0;

    /** @var array<int, array{0:string,1:string,2:string,3:string,4:int,5:int,6:bool,7:?string}> */
    private array $teamDefs = [
        // [eventSlug, teamName, teamStatus, submissionStatus, memberCount, maxMembers, recruiting, rejectionReason]
        ['ds-1-ai-hackathon-2027', 'فريق النخبة التقنية', 'open', 'approved', 3, 4, false, null],
        ['ds-1-ai-hackathon-2027', 'فريق ByteBuilders', 'open', 'approved', 3, 4, false, null],
        ['ds-1-ai-hackathon-2027', 'فريق DeepThinkers', 'open', 'submitted', 3, 4, false, null],
        ['ds-1-ai-hackathon-2027', 'فريق NeuralNet', 'closed', 'rejected', 2, 4, false, 'لم يستوفِ الفريق معايير المرحلة الأولى من المسابقة.'],
        ['ds-2-mobile-apps-challenge', 'فريق AppForge', 'open', 'approved', 3, 3, false, null],
        ['ds-2-mobile-apps-challenge', 'فريق MobileMasters', 'open', 'submitted', 2, 3, false, null],
        ['ds-2-mobile-apps-challenge', 'فريق CodeCraft', 'closed', 'rejected', 2, 3, false, 'المشروع المقدم لا يطابق متطلبات المسابقة.'],
        ['ds-4-smart-cities-hackathon', 'فريق SmartTech', 'open', 'submitted', 4, 5, false, null],
        ['ds-4-smart-cities-hackathon', 'فريق UrbanInnovators', 'open', 'draft', 3, 5, true, null],
        ['ds-6-cybersecurity-ctf', 'فريق CyberGuard', 'open', 'approved', 3, 4, false, null],
        ['ds-6-cybersecurity-ctf', 'فريق ZeroDay', 'open', 'submitted', 3, 4, false, null],
        ['ds-7-graduation-projects', 'فريق Innovators', 'open', 'draft', 2, 4, true, null],
        ['ds-11-blockchain-web3', 'فريق Web3Pioneers', 'open', 'draft', 2, 4, true, null],
    ];

    public function run(): void
    {
        $this->now = now();

        $this->studentIds = DB::table('users')
            ->where('role', 'user')
            ->where('status', 'active')
            ->where('email', '!=', 'student@eventify.local')
            ->orderBy('id')
            ->pluck('id')
            ->all();

        $needed = array_sum(array_column($this->teamDefs, 4));
        if (count($this->studentIds) < $needed) {
            throw new \RuntimeException(
                "TeamSeeder needs at least {$needed} active student accounts. Found: " . count($this->studentIds)
            );
        }

        $slugs = array_values(array_unique(array_column($this->teamDefs, 0)));
        $eventIds = DB::table('events')
            ->whereIn('slug', $slugs)
            ->pluck('id', 'slug')
            ->all();

        foreach ($this->teamDefs as $def) {
            [$eventSlug, $name, $teamStatus, $submission, $memberCount, $maxMembers, $recruiting, $rejectionReason] = $def;

            if (!isset($eventIds[$eventSlug])) {
                throw new \RuntimeException("Event '{$eventSlug}' not found. Run EventSeeder first.");
            }

            $eventId = (int) $eventIds[$eventSlug];
            $leaderId = $this->nextStudent();

            $submittedAt = in_array($submission, ['submitted', 'approved', 'rejected'], true)
                ? $this->now->copy()->subDays(2)
                : null;

            $reviewedAt = in_array($submission, ['approved', 'rejected'], true)
                ? $this->now->copy()->subHours(20)
                : null;

            $teamId = DB::table('teams')->insertGetId([
                'event_id' => $eventId,
                'created_by' => $leaderId,
                'name' => $name,
                'description' => "فريق {$name} — مجموعة من الطلاب المتميزين للمشاركة في هذه المسابقة.",
                'max_members' => $maxMembers,
                'reserved_seats' => 0,
                'is_recruiting' => $recruiting ? 1 : 0,
                'vacancy_role' => $recruiting ? 'مطوّر / مصمم' : null,
                'vacancy_skills' => $recruiting
                    ? json_encode(['Python', 'Problem Solving'], JSON_UNESCAPED_UNICODE)
                    : null,
                'vacancy_description' => $recruiting ? 'نبحث عن أعضاء متحمسين للانضمام إلى الفريق.' : null,
                'status' => $teamStatus,
                'submission_status' => $submission,
                'submitted_at' => $submittedAt,
                'reviewed_at' => $reviewedAt,
                'rejection_reason' => $rejectionReason,
                'created_at' => $this->now->copy()->subDays(10),
                'updated_at' => $this->now,
            ]);

            $memberIds = [$leaderId];
            for ($i = 1; $i < $memberCount; $i++) {
                $memberIds[] = $this->nextStudent();
            }

            $regStatus = match ($submission) {
                'approved' => 'confirmed',
                'rejected' => 'rejected',
                default => 'pending',
            };

            foreach ($memberIds as $i => $userId) {
                DB::table('team_members')->insert([
                    'team_id' => $teamId,
                    'user_id' => $userId,
                    'role' => $i === 0 ? 'leader' : 'member',
                    'status' => 'approved',
                    'requested_at' => $this->now->copy()->subDays(10),
                    'responded_at' => $this->now->copy()->subDays(9),
                    'created_at' => $this->now->copy()->subDays(10),
                    'updated_at' => $this->now,
                ]);

                DB::table('event_registrations')->insert([
                    'event_id' => $eventId,
                    'user_id' => $userId,
                    'team_id' => $teamId,
                    'status' => $regStatus,
                    'rejection_reason' => $submission === 'rejected' ? $rejectionReason : null,
                    'rejection_count' => $submission === 'rejected' ? 1 : 0,
                    'reviewed_at' => in_array($regStatus, ['confirmed', 'rejected'], true)
                        ? $this->now->copy()->subHours(20)
                        : null,
                    'registered_at' => $this->now->copy()->subDays(10),
                    'created_at' => $this->now->copy()->subDays(10),
                    'updated_at' => $this->now,
                ]);
            }
        }
    }

    private function nextStudent(): int
    {
        $id = $this->studentIds[$this->studentIdx % count($this->studentIds)];
        $this->studentIdx++;

        return $id;
    }
}