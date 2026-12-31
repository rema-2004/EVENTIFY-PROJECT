<?php

namespace Database\Seeders\Dataset;

use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * 60 events across every type and status, owned by approved organizations,
 * with relative dates so registration state (open / live / ended) stays
 * useful whenever the dataset is (re)seeded.
 *
 * competitions share their PK with events.id — created inline here.
 * cover_image is filled later by ImageAssetSeeder.
 *
 * Ordering dependency: OrganizationSeeder must run first.
 */
class EventSeeder extends Seeder
{
    private Carbon $now;
    /** @var array<int,int> */
    private array $orgIds = [];
    private int $seq = 0;

    public function run(): void
    {
        $this->now = now();
        $this->orgIds = DB::table('organizations')
            ->whereNull('deleted_at')
            ->where('status', 'approved')
            ->orderBy('id')
            ->pluck('id')
            ->all();

        if (empty($this->orgIds)) {
            throw new \RuntimeException(
                'EventSeeder requires at least one approved organization. Run OrganizationSeeder first.'
            );
        }

        $this->seedCompetitions();
        $this->seedWorkshops();
        $this->seedEvents();
        $this->seedCourses();
    }

    // ─── 15 competitions ─────────────────────────────────────────
    private function seedCompetitions(): void
    {
        $defs = [
            // [title, slug, status, when, participation, min, max, prize, capacity, location]
            ['هاكاثون الذكاء الاصطناعي 2027 - AI Hackathon', 'ai-hackathon-2027', 'published', 'upcoming', 'team', 2, 4, '5,000 JOD', 100, 'عمّان، الأردن'],
            ['تحدي تطبيقات الموبايل - Mobile Apps Challenge', 'mobile-apps-challenge', 'published', 'upcoming', 'team', 2, 3, '3,000 JOD', 60, 'عمّان، الأردن'],
            ['مسابقة البرمجة التنافسية - Competitive Programming', 'competitive-programming', 'published', 'upcoming', 'solo', null, null, '1,500 JOD', 200, 'Online'],
            ['هاكاثون المدن الذكية - Smart Cities Hackathon', 'smart-cities-hackathon', 'published', 'upcoming', 'team', 3, 5, '7,000 JOD', 80, 'إربد، الأردن'],
            ['مسابقة تصميم UI/UX', 'ui-ux-contest', 'published', 'upcoming', 'solo', null, null, '1,000 JOD', 150, 'عمّان، الأردن'],
            ['تحدي الأمن السيبراني - CTF Challenge', 'cybersecurity-ctf', 'published', 'upcoming', 'team', 2, 4, '4,000 JOD', 120, 'Online'],
            ['مسابقة مشاريع التخرج - Graduation Projects', 'graduation-projects', 'published', 'upcoming', 'both', 2, 4, 'شهادات + جوائز نقدية', 200, 'عمّان، الأردن'],
            ['هاكاثون الصحة الرقمية - Digital Health', 'digital-health-hackathon', 'published', 'upcoming', 'team', 2, 5, '6,000 JOD', 90, 'عمّان، الأردن'],
            ['مسابقة الروبوتات - Robotics Challenge', 'robotics-challenge', 'published', 'upcoming', 'team', 3, 5, '5,500 JOD', 70, 'الزرقاء، الأردن'],
            ['تحدي البيانات المفتوحة - Open Data Challenge', 'open-data-challenge', 'published', 'live', 'both', 1, 4, '2,000 JOD', 100, 'Online'],
            ['مسابقة Blockchain & Web3 Innovation', 'blockchain-web3', 'published', 'live', 'team', 2, 4, '8,000 USD', 60, 'عمّان، الأردن'],
            ['مسابقة التسويق الرقمي - Digital Marketing Contest', 'digital-marketing-contest', 'published', 'past', 'solo', null, null, '1,200 JOD', 100, 'Online'],
            ['هاكاثون الطاقة المتجددة - Renewable Energy', 'renewable-energy-hackathon', 'pending_review', 'upcoming', 'team', 2, 4, '4,500 JOD', 80, 'العقبة، الأردن'],
            ['تحدي إنترنت الأشياء - IoT Challenge', 'iot-challenge', 'draft', 'upcoming', 'team', 2, 4, '3,500 JOD', 50, 'عمّان، الأردن'],
            ['مسابقة أفكار ريادية - Startup Pitch', 'startup-pitch', 'rejected', 'upcoming', 'both', 1, 3, '3,000 JOD', 100, 'عمّان، الأردن'],
        ];

        foreach ($defs as $def) {
            [$title, $slug, $status, $when, $participation, $min, $max, $prize, $capacity, $location] = $def;

            $id = $this->createEvent([
                'title' => $title,
                'slug' => $slug,
                'type' => 'competition',
                'status' => $status,
                'when' => $when,
                'capacity' => $capacity,
                'location' => $location,
                'requirements' => 'الالتزام بشروط المسابقة والمشاركة الفعّالة في جميع المراحل.',
                'admin_notes' => $status === 'rejected'
                    ? 'المسابقة تحتاج توضيحاً أكثر لمعايير التحكيم والجدول الزمني.'
                    : null,
            ]);

            DB::table('competitions')->insert([
                'id' => $id,
                'team_size' => $this->teamSizeText($participation, $min, $max),
                'prize' => $prize,
                'participation_type' => $participation,
                'min_team_size' => $min,
                'max_team_size' => $max,
            ]);
        }
    }

    // ─── 20 workshops ────────────────────────────────────────────
    private function seedWorkshops(): void
    {
        $defs = [
            // [title, slug, status, when, capacity, location]
            ['ورشة React للمبتدئين', 'react-basics-workshop', 'published', 'upcoming', 50, 'عمّان، الأردن'],
            ['ورشة Python وتحليل البيانات', 'python-data-analysis', 'published', 'upcoming', 40, 'Online'],
            ['ورشة Laravel API', 'laravel-api-workshop', 'published', 'upcoming', 45, 'عمّان، الأردن'],
            ['ورشة Node.js و Express', 'nodejs-express-workshop', 'published', 'upcoming', 50, 'Online'],
            ['ورشة Docker و Kubernetes', 'docker-kubernetes', 'published', 'upcoming', 35, 'عمّان، الأردن'],
            ['ورشة Machine Learning التطبيقية', 'ml-workshop', 'published', 'upcoming', 60, 'إربد، الأردن'],
            ['ورشة تصميم Figma', 'figma-workshop', 'published', 'upcoming', 40, 'Online'],
            ['ورشة Git & GitHub', 'git-github-workshop', 'published', 'upcoming', 80, 'عمّان، الأردن'],
            ['ورشة Flutter', 'flutter-workshop', 'published', 'upcoming', 45, 'الزرقاء، الأردن'],
            ['ورشة SQL المتقدم', 'sql-advanced-workshop', 'published', 'upcoming', 50, 'Online'],
            ['ورشة الأمن السيبراني التطبيقي', 'cybersecurity-workshop', 'published', 'live', 40, 'عمّان، الأردن'],
            ['ورشة Microsoft Excel الاحترافية', 'excel-workshop', 'published', 'upcoming', 60, 'Online'],
            ['ورشة Power BI', 'powerbi-workshop', 'published', 'upcoming', 40, 'Online'],
            ['ورشة Adobe Photoshop', 'photoshop-workshop', 'published', 'upcoming', 35, 'عمّان، الأردن'],
            ['ورشة Agile Project Management', 'agile-pm-workshop', 'published', 'upcoming', 50, 'عمّان، الأردن'],
            ['ورشة كتابة المحتوى الرقمي', 'content-writing-workshop', 'pending_review', 'upcoming', 30, 'Online'],
            ['ورشة التسويق الرقمي', 'digital-marketing-workshop', 'pending_review', 'upcoming', 40, 'Online'],
            ['ورشة Linux للمبتدئين', 'linux-basics-workshop', 'draft', 'upcoming', null, 'Online'],
            ['ورشة Java OOP', 'java-oop-workshop', 'published', 'past', 40, 'عمّان، الأردن'],
            ['ورشة C++ المتقدمة', 'cpp-advanced-workshop', 'published', 'past', 35, 'إربد، الأردن'],
        ];

        foreach ($defs as $def) {
            [$title, $slug, $status, $when, $capacity, $location] = $def;
            $this->createEvent([
                'title' => $title,
                'slug' => $slug,
                'type' => 'workshop',
                'status' => $status,
                'when' => $when,
                'capacity' => $capacity,
                'location' => $location,
                'requirements' => 'حضور شخصي أو أونلاين، جهاز محمول للممارسة العملية.',
            ]);
        }
    }

    // ─── 15 events ───────────────────────────────────────────────
    private function seedEvents(): void
    {
        $defs = [
            ['ملتقى التوظيف التقني - Tech Career Fair', 'tech-career-fair', 'published', 'upcoming', 300, 'عمّان، الأردن'],
            ['يوم المهنة في الجامعة الأردنية', 'uj-career-day', 'published', 'upcoming', 400, 'عمّان، الأردن'],
            ['مؤتمر الابتكار الطلابي', 'student-innovation-conf', 'published', 'upcoming', 250, 'إربد، الأردن'],
            ['معرض المشاريع الجامعية', 'projects-expo', 'published', 'upcoming', 350, 'عمّان، الأردن'],
            ['ملتقى ريادة الأعمال', 'entrepreneurship-meetup', 'published', 'upcoming', 150, 'عمّان، الأردن'],
            ['مؤتمر الذكاء الاصطناعي الأردني', 'jordan-ai-conf', 'published', 'upcoming', 500, 'عمّان، الأردن'],
            ['يوم الصحة النفسية للطلاب', 'student-mental-health-day', 'published', 'upcoming', 200, 'الزرقاء، الأردن'],
            ['معرض التعليم العالي', 'higher-ed-expo', 'published', 'live', 400, 'عمّان، الأردن'],
            ['مؤتمر التحول الرقمي', 'digital-transformation-conf', 'published', 'live', 300, 'عمّان، الأردن'],
            ['ملتقى الشركات الناشئة', 'startups-meetup', 'published', 'upcoming', 180, 'عمّان، الأردن'],
            ['يوم التطوع الطلابي', 'student-volunteer-day', 'pending_review', 'upcoming', 120, 'إربد، الأردن'],
            ['مؤتمر الطاقة المتجددة', 'renewable-energy-conf', 'pending_review', 'upcoming', 250, 'العقبة، الأردن'],
            ['حفل تكريم المتفوقين', 'honors-ceremony', 'draft', 'upcoming', 300, 'عمّان، الأردن'],
            ['معرض الكتاب الجامعي', 'university-book-fair', 'rejected', 'upcoming', 200, 'عمّان، الأردن'],
            ['اليوم الرياضي الجامعي', 'university-sports-day', 'cancelled', 'upcoming', 500, 'الزرقاء، الأردن'],
        ];

        foreach ($defs as $def) {
            [$title, $slug, $status, $when, $capacity, $location] = $def;
            $this->createEvent([
                'title' => $title,
                'slug' => $slug,
                'type' => 'event',
                'status' => $status,
                'when' => $when,
                'capacity' => $capacity,
                'location' => $location,
            ]);
        }
    }

    // ─── 10 courses ──────────────────────────────────────────────
    private function seedCourses(): void
    {
        $defs = [
            ['دورة تطوير الويب الشاملة - Full Stack', 'fullstack-web-course', 'published', 'upcoming', 100, 'Online'],
            ['دورة Python من الصفر', 'python-from-scratch', 'published', 'upcoming', 120, 'Online'],
            ['دورة Machine Learning التطبيقية', 'ml-applied-course', 'published', 'upcoming', 80, 'Online'],
            ['دورة تصميم UI/UX', 'ui-ux-course', 'published', 'upcoming', 60, 'عمّان، الأردن'],
            ['دورة إدارة المشاريع الاحترافية', 'pm-professional-course', 'published', 'upcoming', 90, 'Online'],
            ['دورة التسويق الرقمي', 'digital-marketing-course', 'published', 'live', 80, 'Online'],
            ['دورة الأمن السيبراني', 'cybersecurity-course', 'pending_review', 'upcoming', 70, 'عمّان، الأردن'],
            ['دورة React المتقدم', 'react-advanced-course', 'draft', 'upcoming', null, 'Online'],
            ['دورة Laravel API المتقدم', 'laravel-api-course', 'rejected', 'upcoming', 60, 'Online'],
            ['دورة تحليل البيانات', 'data-analysis-course', 'published', 'past', 100, 'Online'],
        ];

        foreach ($defs as $def) {
            [$title, $slug, $status, $when, $capacity, $location] = $def;
            $this->createEvent([
                'title' => $title,
                'slug' => $slug,
                'type' => 'course',
                'status' => $status,
                'when' => $when,
                'capacity' => $capacity,
                'location' => $location,
                'requirements' => 'متابعة الدروس، إنجاز المشاريع التطبيقية، والالتزام بالمواعيد.',
            ]);
        }
    }

    // ─── Helpers ────────────────────────────────────────────────
    private function createEvent(array $cfg): int
    {
        $this->seq++;
        $orgId = $this->orgIds[($this->seq - 1) % count($this->orgIds)];
        [$start, $end, $regStart, $regDeadline] = $this->datesFor($cfg['when']);

        return DB::table('events')->insertGetId([
            'organization_id' => $orgId,
            'created_by' => null,
            'title' => $cfg['title'],
            'slug' => 'ds-' . $this->seq . '-' . $cfg['slug'],
            'description' => $this->autoDescription($cfg['title'], $cfg['type']),
            'type' => $cfg['type'],
            'cover_image' => null,
            'location' => $cfg['location'] ?? 'عمّان، الأردن',
            'requirements' => $cfg['requirements'] ?? null,
            'start_date' => $start,
            'end_date' => $end,
            'registration_start_date' => $regStart,
            'registration_deadline' => $regDeadline,
            'capacity' => $cfg['capacity'] ?? null,
            'status' => $cfg['status'],
            'admin_notes' => $cfg['admin_notes'] ?? null,
            'created_at' => $this->now,
            'updated_at' => $this->now,
        ]);
    }

    private function datesFor(string $when): array
    {
        $spread = $this->seq * 2; // 0..120 days spread across events

        switch ($when) {
            case 'live':
                $start = $this->now->copy()->subDay();
                $end = $this->now->copy()->addDays(3);
                $regStart = $this->now->copy()->subDays(10);
                $regDeadline = $this->now->copy()->subDays(2);
                break;

            case 'past':
                $start = $this->now->copy()->subDays(60 + $spread);
                $end = $start->copy()->addDays(3);
                $regStart = $start->copy()->subDays(15);
                $regDeadline = $start->copy()->subDay();
                break;

            case 'upcoming':
            default:
                $start = $this->now->copy()->addDays(20 + $spread);
                $end = $start->copy()->addDays(2);
                $regStart = $this->now->copy()->subDays(3);
                $regDeadline = $start->copy()->subDay();
                break;
        }

        return [$start, $end, $regStart, $regDeadline];
    }

    private function autoDescription(string $title, string $type): string
    {
        $label = match ($type) {
            'competition' => 'مسابقة تنافسية',
            'workshop' => 'ورشة عمل تطبيقية',
            'event' => 'فعالية',
            'course' => 'دورة تدريبية متخصصة',
            default => 'فعالية',
        };

        return "{$title} — {$label} من تنظيم جهة معتمدة على منصة EVENTIFY. "
            . "تتضمن جلسات تفاعلية وأنشطة عملية وفرصاً للتواصل مع الخبراء والمشاركين.";
    }

    private function teamSizeText(?string $participation, ?int $min, ?int $max): ?string
    {
        if ($participation === 'solo') {
            return null;
        }
        if ($min !== null && $max !== null) {
            return "{$min}-{$max} members";
        }
        if ($min !== null) {
            return "{$min}+ members";
        }

        return null;
    }
}