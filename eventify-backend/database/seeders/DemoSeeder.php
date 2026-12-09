<?php

namespace Database\Seeders;

use App\Models\AuditLog;
use App\Models\Competition;
use App\Models\Course;
use App\Models\ChallengeSubmission;
use App\Models\Event;
use App\Models\EventRegistration;
use App\Models\Organization;
use App\Models\SavedOpportunity;
use App\Models\Skill;
use App\Models\Team;
use App\Models\TeamMember;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Demo data for manually testing the app end to end.
 *
 *   php artisan db:seed --class=DemoSeeder
 *
 * Safe to run more than once: every row is matched by a unique key
 * (email / slug / pair of ids), so re-running updates instead of duplicating.
 * Existing non-demo data is not touched.
 *
 * All demo accounts use the password: Password@123
 */
class DemoSeeder extends Seeder
{
    public const PASSWORD = 'Password@123';

    public function run(): void
    {
        Model::unguarded(function () {
            $users = $this->users();
            $orgs = $this->organizations();
            $events = $this->events($orgs);
            $this->skills($users);
            $this->studentDemographics($users);
            $this->registrations($events, $users);
            $this->teams($events, $users);
            $this->studentProfileData($users['student'], $events);
            $this->notifications($users, $orgs);
            $this->auditLogs($users['admin'], $orgs, $events);
        });
    }

    /** @return array<string, User> */
    private function users(): array
    {
        $rows = [
            'admin' => ['Demo Admin', 'admin@eventify.test', User::ROLE_ADMIN, User::STATUS_ACTIVE],
            'student' => ['Sara Ahmad', 'student@eventify.test', User::ROLE_USER, User::STATUS_ACTIVE],
            'student2' => ['Omar Khalid', 'omar@eventify.test', User::ROLE_USER, User::STATUS_ACTIVE],
            'student3' => ['Lina Yousef', 'lina@eventify.test', User::ROLE_USER, User::STATUS_ACTIVE],
            'student4' => ['Yazan Haddad', 'yazan@eventify.test', User::ROLE_USER, User::STATUS_ACTIVE],
            'suspended' => ['Suspended Student', 'suspended@eventify.test', User::ROLE_USER, User::STATUS_SUSPENDED],
            'banned' => ['Banned Student', 'banned@eventify.test', User::ROLE_USER, User::STATUS_BANNED],
            // New rows go at the end: the phone number is derived from the position.
            'student5' => ['Noor Salem', 'noor@eventify.test', User::ROLE_USER, User::STATUS_ACTIVE],
            'student6' => ['Rami Nasser', 'rami@eventify.test', User::ROLE_USER, User::STATUS_ACTIVE],
            // No skills → profile incomplete → shows the onboarding flow after login.
            'newbie' => ['New Student', 'newbie@eventify.test', User::ROLE_USER, User::STATUS_ACTIVE],
        ];

        $users = [];
        foreach ($rows as $key => [$name, $email, $role, $status]) {
            $users[$key] = User::withTrashed()->updateOrCreate(['email' => $email], [
                'name' => $name,
                'password' => self::PASSWORD,
                'role' => $role,
                'status' => $status,
                'provider' => User::PROVIDER_LOCAL,
                'email_verified_at' => now(),
                'deleted_at' => null,
                'phone' => '0790000' . str_pad((string) (count($users) + 1), 3, '0', STR_PAD_LEFT),
                'headline' => $role === User::ROLE_ADMIN ? 'Platform administrator' : ($key === 'newbie' ? null : 'Computer Science student'),
                'location' => 'Amman, Jordan',
                'about' => 'Demo account for testing Eventify.',
                'open_to_opportunities' => true,
                'interests' => ['AI', 'Web Development', 'Design'],
                'experience' => [],
            ]);
        }

        return $users;
    }

    /** @return array<string, Organization> */
    private function organizations(): array
    {
        $rows = [
            'approved' => ['Tech Hub Jordan', 'org@eventify.test', Organization::STATUS_APPROVED, Organization::TYPE_COMPANY],
            'university' => ['Amman Tech University', 'uni@eventify.test', Organization::STATUS_APPROVED, Organization::TYPE_UNIVERSITY],
            'pending' => ['New Startup Co', 'pending-org@eventify.test', Organization::STATUS_PENDING, Organization::TYPE_STARTUP],
            'rejected' => ['Rejected NGO', 'rejected-org@eventify.test', Organization::STATUS_REJECTED, Organization::TYPE_NGO],
            // Signed up (step 1) but never sent the verification request (step 2):
            // login answers "registration not complete", signing up again reuses the row.
            'unsubmitted' => ['Unfinished Signup Co', 'unsubmitted-org@eventify.test', Organization::STATUS_PENDING, Organization::TYPE_COMPANY],
            // Rejected twice (Organization::MAX_REJECTIONS): this email cannot apply again.
            'blocked' => ['Twice Rejected Org', 'blocked-org@eventify.test', Organization::STATUS_REJECTED, Organization::TYPE_OTHER],
        ];

        $orgs = [];
        foreach ($rows as $key => [$name, $email, $status, $type]) {
            // Every org except the unfinished one went through the verification step,
            // so it carries what POST /org/verification stores.
            $submitted = $key !== 'unsubmitted';
            $license = $submitted ? $this->demoLicense(Str::slug($name)) : null;

            $orgs[$key] = Organization::withTrashed()->updateOrCreate(['email' => $email], [
                'representative_name' => $submitted ? 'Demo Representative' : null,
                'representative_title' => $submitted ? 'Manager' : null,
                'representative_phone' => $submitted ? '0791234567' : null,
                'license_document' => $license,
                'verification_submitted_at' => $submitted ? now()->subDays(3) : null,
                'authority_confirmed_at' => $submitted ? now()->subDays(3) : null,
                'accuracy_confirmed_at' => $submitted ? now()->subDays(3) : null,
                'rejection_count' => match ($key) { 'rejected' => 1, 'blocked' => Organization::MAX_REJECTIONS, default => 0 },
                'name' => $name,
                'slug' => Str::slug($name),
                'password' => self::PASSWORD,
                'status' => $status,
                'type' => $type,
                'phone' => '065000' . (count($orgs) + 100),
                'description' => "{$name} — demo organization for testing.",
                'website' => 'https://example.com',
                'city' => 'Amman',
                'country' => 'Jordan',
                'verified_at' => $status === Organization::STATUS_APPROVED ? now() : null,
                'admin_notes' => $status === Organization::STATUS_REJECTED ? 'License document was not readable.' : null,
                'deleted_at' => null,
            ]);

            $orgs[$key]->tokens()->delete();
            $orgs[$key]->documents()->delete();
            if ($license) {
                $orgs[$key]->documents()->create([
                    'kind' => 'verification',
                    'path' => $license,
                    'original_name' => 'license.pdf',
                    'mime_type' => 'application/pdf',
                    'size' => Storage::disk('local')->size($license),
                ]);
            }
        }

        return $orgs;
    }

    /** A tiny real PDF on the private disk, so the admin can open the license. */
    private function demoLicense(string $slug): string
    {
        $path = "licenses/demo-{$slug}.pdf";
        $text = "BT /F1 24 Tf 72 760 Td (Demo license - {$slug}) Tj ET";
        $pdf = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"
            . "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"
            . "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n"
            . '4 0 obj<</Length ' . strlen($text) . ">>stream\n{$text}\nendstream endobj\n"
            . "5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\n"
            . "trailer<</Root 1 0 R>>\n%%EOF\n";
        Storage::disk('local')->put($path, $pdf);

        return $path;
    }

    /** major + city for the demo students, so the org reports have data to group. */
    private function studentDemographics(array $users): void
    {
        $rows = [
            'student' => ['it', 'amman'],
            'student2' => ['engineering', 'irbid'],
            'student3' => ['data_ai', 'zarqa'],
            'student4' => ['business', 'amman'],
            'student5' => ['design', 'aqaba'],
            'student6' => ['it', 'irbid'],
        ];

        foreach ($rows as $key => [$major, $city]) {
            $users[$key]->update(['major' => $major, 'city' => $city]);
        }
        // newbie is left empty on purpose: the onboarding wizard asks for them.
    }

    /** @return array<string, Event> */
    private function events(array $orgs): array
    {
        $d = fn (int $days) => now()->addDays($days)->startOfHour();

        // key => [org, title, type, status, start, end, deadline, location, capacity, competition?]
        $rows = [
            'hackathon' => [$orgs['approved'], 'Demo AI Hackathon 2026', Event::TYPE_COMPETITION, Event::STATUS_PUBLISHED, $d(20), $d(22), $d(15), 'Amman, JO', 100,
                ['prize' => '5,000 JOD', 'team_size' => '2-4 members', 'participation_type' => Competition::PARTICIPATION_TEAM, 'min_team_size' => 2, 'max_team_size' => 4]],
            'coding' => [$orgs['university'], 'Demo Solo Coding Contest', Event::TYPE_COMPETITION, Event::STATUS_PUBLISHED, $d(10), $d(10), $d(7), 'Online', 200,
                ['prize' => 'Certificates + 1,000 JOD', 'team_size' => 'Individual', 'participation_type' => Competition::PARTICIPATION_SOLO, 'min_team_size' => 1, 'max_team_size' => 1]],
            'workshop' => [$orgs['approved'], 'Demo React Workshop', Event::TYPE_WORKSHOP, Event::STATUS_PUBLISHED, $d(5), $d(5), $d(3), 'Online', 40, null],
            'course' => [$orgs['university'], 'Demo Laravel Course', Event::TYPE_COURSE, Event::STATUS_PUBLISHED, $d(12), $d(42), $d(10), 'Amman Tech University', 30, null],
            'fair' => [$orgs['university'], 'Demo Tech Career Fair', Event::TYPE_EVENT, Event::STATUS_PUBLISHED, $d(25), $d(25), $d(23), 'Amman, JO', null, null],            'pending' => [$orgs['approved'], 'Demo Cybersecurity CTF (pending review)', Event::TYPE_COMPETITION, Event::STATUS_PENDING_REVIEW, $d(30), $d(31), $d(27), 'Irbid, JO', 60,
                ['prize' => '2,000 JOD', 'team_size' => '1-3 members', 'participation_type' => Competition::PARTICIPATION_BOTH, 'min_team_size' => 1, 'max_team_size' => 3]],
            'pending2' => [$orgs['university'], 'Demo UX Design Bootcamp (pending review)', Event::TYPE_WORKSHOP, Event::STATUS_PENDING_REVIEW, $d(18), $d(19), $d(16), 'Amman, JO', 25, null],
            'rejected' => [$orgs['approved'], 'Demo Rejected Event', Event::TYPE_EVENT, Event::STATUS_REJECTED, $d(14), $d(14), $d(12), 'Zarqa, JO', null, null],
            'draft' => [$orgs['approved'], 'Demo Draft Workshop', Event::TYPE_WORKSHOP, Event::STATUS_DRAFT, null, null, null, null, null, null],
            'ended' => [$orgs['approved'], 'Demo Past Meetup', Event::TYPE_EVENT, Event::STATUS_COMPLETED, $d(-20), $d(-20), $d(-25), 'Amman, JO', 50, null],
        ];

        $events = [];
        foreach ($rows as $key => [$org, $title, $type, $status, $start, $end, $deadline, $location, $capacity, $competition]) {
            $event = Event::withTrashed()->updateOrCreate(['slug' => Str::slug($title)], [
                'organization_id' => $org->id,
                'title' => $title,
                'description' => "{$title}: demo description so the details page has some text to show.",
                'type' => $type,
                'status' => $status,
                'location' => $location,
                'requirements' => 'Laptop and basic programming knowledge.',
                'start_date' => $start,
                'end_date' => $end,
                'registration_deadline' => $deadline,
                'capacity' => $capacity,
                'admin_notes' => $status === Event::STATUS_REJECTED ? 'Missing agenda and speaker details.' : null,
                'deleted_at' => null,
            ]);

            if ($competition) {
                Competition::updateOrCreate(['id' => $event->id], $competition);
            }

            $events[$key] = $event;
        }

        return $events;
    }

    private function skills(array $users): void
    {
        $ids = collect(['React', 'Laravel', 'Python', 'UI/UX', 'Machine Learning', 'Cybersecurity'])
            ->map(fn ($name) => Skill::firstOrCreate(['slug' => Str::slug($name)], ['name' => $name])->id);

        // A headline + at least one skill = complete profile (User::isProfileComplete),
        // so every demo student except "newbie" skips the onboarding gate.
        $sets = [
            'student' => [0, 1, 2], 'student2' => [2, 3, 4], 'student3' => [4, 2],
            'student4' => [0, 5], 'student5' => [1, 3], 'student6' => [0, 2],
        ];
        foreach ($sets as $key => $indexes) {
            $users[$key]->skills()->sync(collect($indexes)->map(fn ($i) => $ids[$i])->all());
        }
        $users['newbie']->skills()->sync([]);
    }

    private function registrations(array $events, array $users): void
    {
        // Reset: re-running the seeder brings the demo back to a known state,
        // dropping registrations/teams/saved rows left over from manual testing.
        $eventIds = collect($events)->pluck('id')->all();
        $userIds = collect($users)->pluck('id')->all();
        EventRegistration::whereIn('event_id', $eventIds)->whereIn('user_id', $userIds)->delete();
        $teamIds = Team::withTrashed()->whereIn('event_id', $eventIds)->pluck('id');
        EventRegistration::whereIn('team_id', $teamIds)->delete();
        TeamMember::whereIn('team_id', $teamIds)->delete();
        DB::table('team_skills')->whereIn('team_id', $teamIds)->delete();
        Team::withTrashed()->whereIn('id', $teamIds)->forceDelete();
        SavedOpportunity::whereIn('user_id', $userIds)->whereIn('event_id', $eventIds)->delete();

        $rows = [
            // Individual registrations — gives the org "Applicants" page all states.
            [$events['workshop'], $users['student'], EventRegistration::STATUS_CONFIRMED],
            [$events['workshop'], $users['student2'], EventRegistration::STATUS_PENDING],
            [$events['workshop'], $users['student3'], EventRegistration::STATUS_PENDING],
            [$events['workshop'], $users['student4'], EventRegistration::STATUS_REJECTED],
            [$events['coding'], $users['student'], EventRegistration::STATUS_PENDING],
            [$events['coding'], $users['student3'], EventRegistration::STATUS_CONFIRMED],
            [$events['course'], $users['student'], EventRegistration::STATUS_CANCELLED],
            [$events['course'], $users['student2'], EventRegistration::STATUS_CONFIRMED],
            [$events['ended'], $users['student'], EventRegistration::STATUS_CONFIRMED],
        ];

        foreach ($rows as [$event, $user, $status]) {
            EventRegistration::updateOrCreate(
                ['event_id' => $event->id, 'user_id' => $user->id],
                [
                    'status' => $status,
                    'registered_at' => now()->subDays(3),
                    'reviewed_at' => in_array($status, [EventRegistration::STATUS_CONFIRMED, EventRegistration::STATUS_REJECTED]) ? now()->subDay() : null,
                    'rejection_reason' => $status === EventRegistration::STATUS_REJECTED ? 'Workshop capacity reached for your track.' : null,
                    'rejection_count' => $status === EventRegistration::STATUS_REJECTED ? 1 : 0,
                ]
            );
        }
    }

    private function teams(array $events, array $users): void
    {
        $hackathon = $events['hackathon'];

        // Mirrors what the API does: every member (leader, approved member and
        // pending requester) holds a pending registration linked to the team;
        // the organization confirms them all when it approves the team.
        $make = function (string $name, User $leader, array $attrs, array $members, array $skills) use ($hackathon) {
            $team = Team::create(array_merge([
                'event_id' => $hackathon->id,
                'name' => $name,
                'created_by' => $leader->id,
                'max_members' => 4,
                'is_recruiting' => true,
                'status' => Team::STATUS_OPEN,
                'submission_status' => Team::SUBMISSION_DRAFT,
            ], $attrs));

            foreach ([[$leader, TeamMember::ROLE_LEADER, TeamMember::STATUS_APPROVED], ...$members] as [$user, $role, $status]) {
                $this->member($team, $user, $role, $status);
                EventRegistration::create([
                    'event_id' => $hackathon->id,
                    'user_id' => $user->id,
                    'team_id' => $team->id,
                    'status' => EventRegistration::STATUS_PENDING,
                    'registered_at' => now()->subDays(2),
                ]);
            }

            $team->skills()->sync(Skill::whereIn('name', $skills)->pluck('id')->all());

            return $team;
        };

        // Main student's team: draft, recruiting, one approved member and one
        // pending join request (leader can accept/reject it, then submit).
        $make('Demo Team Alpha', $users['student'], ['description' => 'Building an AI study assistant.'], [
            [$users['student2'], TeamMember::ROLE_MEMBER, TeamMember::STATUS_APPROVED],
            [$users['student4'], TeamMember::ROLE_MEMBER, TeamMember::STATUS_PENDING],
        ], ['React', 'Python']);

        // Draft team with a free seat — other students can request to join.
        $make('Demo Team Beta', $users['student3'], [
            'description' => 'Smart traffic analysis with computer vision.',
            'max_members' => 3,
        ], [], ['Machine Learning']);

        // Submitted team waiting for the organization's review.
        $make('Demo Team Gamma', $users['student5'], [
            'description' => 'Accessible campus navigation app.',
            'max_members' => 3,
            'is_recruiting' => false,
            'submission_status' => Team::SUBMISSION_SUBMITTED,
            'submitted_at' => now()->subDay(),
        ], [
            [$users['student6'], TeamMember::ROLE_MEMBER, TeamMember::STATUS_APPROVED],
        ], ['UI/UX', 'Laravel']);
    }

    private function member(Team $team, User $user, string $role, string $status): void
    {
        TeamMember::create([
            'team_id' => $team->id,
            'user_id' => $user->id,
            'role' => $role,
            'status' => $status,
            'requested_at' => now()->subDays(2),
            'responded_at' => $status === TeamMember::STATUS_PENDING ? null : now()->subDay(),
        ]);
    }

    private function studentProfileData(User $student, array $events): void
    {
        Course::firstOrCreate(
            ['user_id' => $student->id, 'title' => 'Demo: Machine Learning Specialization'],
            ['provider' => 'Coursera', 'completed_at' => now()->subMonths(2)->toDateString()]
        );
        Course::firstOrCreate(
            ['user_id' => $student->id, 'title' => 'Demo: Modern JavaScript'],
            ['provider' => 'Udemy', 'completed_at' => null]
        );

        ChallengeSubmission::firstOrCreate(
            ['user_id' => $student->id, 'title' => 'Demo: Smart Campus App'],
            ['link' => 'https://github.com/example/smart-campus', 'description' => 'Hackathon project demo.']
        );

        foreach (['hackathon', 'fair'] as $key) {
            SavedOpportunity::firstOrCreate(['user_id' => $student->id, 'event_id' => $events[$key]->id]);
        }
    }

    private function notifications(array $users, array $orgs): void
    {
        // Same payload as App\Notifications\PlatformNotification (kind + message
        // + ids), so the pages can style and link them like real ones.
        // Reset: demo accounts get exactly this set on every run.
        foreach ([...array_values($users), ...array_values($orgs)] as $account) {
            $account->notifications()->delete();
        }

        $hackathon = Event::where('slug', 'demo-ai-hackathon-2026')->first();
        $workshop = Event::where('slug', 'demo-react-workshop')->first();
        $alpha = Team::where('name', 'Demo Team Alpha')->first();
        $gamma = Team::where('name', 'Demo Team Gamma')->first();
        $ev = fn (Event $e) => ['event_id' => $e->id, 'event_slug' => $e->slug];

        $samples = [
            [$users['student'], 'team_join_request', "Yazan Haddad asked to join your team \"{$alpha->name}\" for \"{$hackathon->title}\".", ['team_id' => $alpha->id] + $ev($hackathon), null, 1],
            [$users['student'], 'registration_approved', "You are registered and accepted for \"{$workshop->title}\".", $ev($workshop), null, 5],
            [$users['student'], 'event_updated', "\"{$hackathon->title}\" was updated by the organizer.", $ev($hackathon), now(), 26],
            [$users['student4'], 'registration_rejected', "Your registration for \"{$workshop->title}\" was not accepted.", $ev($workshop), null, 20],
            [$orgs['approved'], 'team_submitted', "Team \"{$gamma->name}\" submitted its registration for \"{$hackathon->title}\".", ['team_id' => $gamma->id] + $ev($hackathon), null, 3],
        ];

        foreach ($samples as [$notifiable, $kind, $message, $extra, $readAt, $hoursAgo]) {
            $notifiable->notifications()->create([
                'id' => (string) Str::uuid(),
                'type' => \App\Notifications\PlatformNotification::class,
                'data' => ['kind' => $kind, 'message' => $message] + $extra,
                'read_at' => $readAt,
                'created_at' => now()->subHours($hoursAgo),
                'updated_at' => now()->subHours($hoursAgo),
            ]);
        }
    }

    private function auditLogs(User $admin, array $orgs, array $events): void
    {
        $rows = [
            [AuditLog::TYPE_LOGIN, 'Admin logged in', AuditLog::LOCATION_DASHBOARD, AuditLog::STATUS_SUCCESS, null, null, null],
            [AuditLog::TYPE_APPROVE, 'Approved organization', AuditLog::LOCATION_ORGANIZATIONS, AuditLog::STATUS_SUCCESS, 'organization', $orgs['approved']->id, $orgs['approved']->name],
            [AuditLog::TYPE_REJECT, 'Rejected organization', AuditLog::LOCATION_ORGANIZATIONS, AuditLog::STATUS_SUCCESS, 'organization', $orgs['rejected']->id, $orgs['rejected']->name],
            [AuditLog::TYPE_REJECT, 'Rejected event', AuditLog::LOCATION_EVENTS, AuditLog::STATUS_WARNING, 'event', $events['rejected']->id, $events['rejected']->title],
        ];

        foreach ($rows as $i => [$type, $action, $location, $status, $targetType, $targetId, $label]) {
            $exists = AuditLog::where('actor_id', $admin->id)->where('action', "[demo] {$action}")->exists();
            if ($exists) {
                continue;
            }
            AuditLog::create([
                'actor_type' => 'user',
                'actor_id' => $admin->id,
                'actor_name' => $admin->name,
                'actor_role' => AuditLog::ROLE_ADMIN,
                'type' => $type,
                'action' => "[demo] {$action}",
                'location' => $location,
                'status' => $status,
                'is_sensitive' => $type !== AuditLog::TYPE_LOGIN,
                'target_type' => $targetType,
                'target_id' => $targetId,
                'target_label' => $label,
                'ip_address' => '127.0.0.1',
                'user_agent' => 'DemoSeeder',
                'details' => 'Demo audit row.',
                'metadata' => [],
                'created_at' => now()->subHours(10 - $i),
            ]);
        }
    }
}
