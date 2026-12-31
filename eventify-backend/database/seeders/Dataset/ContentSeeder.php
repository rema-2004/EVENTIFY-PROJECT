<?php

namespace Database\Seeders\Dataset;

use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Mixed content:
 *  - 30 posts (10 new_event, 8 deadline_reminder, 4 results, 8 general)
 *  - 20 user courses (Coursera/Udemy/... — NOT event-type courses)
 *  - 15 challenge submissions (external projects)
 *  - 25 saved opportunities (students → published events)
 *
 * Post image is filled later by ImageAssetSeeder. Dates are deterministic.
 */
class ContentSeeder extends Seeder
{
    private Carbon $now;
    private array $studentIds = [];
    private array $approvedOrgIds = [];
    private array $publishedEventIds = [];

    public function run(): void
    {
        $this->now = now();

        $this->studentIds = DB::table('users')
            ->where('role', 'user')
            ->where('status', 'active')
            ->orderBy('id')
            ->pluck('id')
            ->all();

        $this->approvedOrgIds = DB::table('organizations')
            ->whereNull('deleted_at')
            ->where('status', 'approved')
            ->orderBy('id')
            ->pluck('id')
            ->all();

        $this->publishedEventIds = DB::table('events')
            ->where('status', 'published')
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->pluck('id')
            ->all();

        if (empty($this->studentIds) || empty($this->approvedOrgIds) || empty($this->publishedEventIds)) {
            throw new \RuntimeException('ContentSeeder requires seeded students, approved organizations, and published events.');
        }

        $this->seedPosts();
        $this->seedUserCourses();
        $this->seedChallengeSubmissions();
        $this->seedSavedOpportunities();
    }

    private function seedPosts(): void
    {
        $pastEvents = DB::table('events')
            ->where('status', 'published')
            ->whereNull('deleted_at')
            ->where('end_date', '<', $this->now)
            ->orderBy('id')
            ->get(['id', 'title'])
            ->all();

        $upcomingEvents = DB::table('events')
            ->where('status', 'published')
            ->whereNull('deleted_at')
            ->where('start_date', '>', $this->now)
            ->orderBy('id')
            ->get(['id', 'title'])
            ->all();

        $orgs = $this->approvedOrgIds;
        $seq = 0;

        // 10 new_event (upcoming)
        foreach (array_slice($upcomingEvents, 0, 10) as $event) {
            $seq++;
            $orgId = $orgs[($seq - 1) % count($orgs)];
            $this->insertPost($orgId, $event->id, 'new_event',
                "إعلان انطلاق {$event->title}",
                "يسر منظمي {$event->title} الإعلان عن إطلاق الفعالية. ندعو جميع الطلاب المهتمين للتسجيل والاستفادة من هذه الفرصة المميزة. يرجى الاطلاع على التفاصيل الكاملة والالتزام بالمواعيد المعلنة.",
                $seq
            );
        }

        // 8 deadline_reminder (upcoming, offset 10)
        foreach (array_slice($upcomingEvents, 10, 8) as $event) {
            $seq++;
            $orgId = $orgs[($seq - 1) % count($orgs)];
            $this->insertPost($orgId, $event->id, 'deadline_reminder',
                "تذكير: موعد نهائي للتسجيل في {$event->title}",
                "نذكر جميع الطلاب بأن موعد التسجيل في {$event->title} يقترب. لا تفوتوا الفرصة، بادروا بالتسجيل الآن قبل انتهاء الموعد النهائي.",
                $seq
            );
        }

        // 4 results (past events)
        foreach (array_slice($pastEvents, 0, 4) as $event) {
            $seq++;
            $orgId = $orgs[($seq - 1) % count($orgs)];
            $this->insertPost($orgId, $event->id, 'results',
                "نتائج {$event->title}",
                "نهنئ جميع المشاركين في {$event->title} على جهودهم المميزة. تم الإعلان عن النتائج النهائية، ونبارك للفائزين ونشكر كل من ساهم في إنجاح هذه الفعالية.",
                $seq
            );
        }

        // 8 general (no event_id)
        $generalPosts = [
            ['إعلان هام من منصة EVENTIFY', 'تعلن إدارة منصة EVENTIFY عن إطلاق مجموعة جديدة من الفعاليات والمبادرات الطلابية. تابعونا للمزيد من التفاصيل والتحديثات المستمرة.'],
            ['فتح باب الشراكات مع المنظمات', 'تدعو منصة EVENTIFY جميع المنظمات والشركات الراغبة بالتعاون إلى التواصل معنا لبحث فرص الشراكة والتعاون المشترك.'],
            ['تحديث سياسة التسجيل', 'تم تحديث سياسة التسجيل في الفعاليات لتشمل مزيداً من التسهيلات للطلاب. يرجى الاطلاع على السياسة الجديدة قبل التسجيل.'],
            ['مبادرة جديدة لدعم الطلاب', 'تطلق منصة EVENTIFY مبادرة جديدة لدعم الطلاب المتميزين والمشاركين في الفعاليات، تشمل جوائز وشهادات تقديرية.'],
            ['نصائح للاستعداد للمسابقات', 'نشارككم مجموعة من النصائح القيمة للاستعداد الجيد للمسابقات والفعاليات الطلابية والاستفادة القصوى من الفرص المتاحة.'],
            ['الإعلان عن الفعاليات القادمة', 'نستعرض لكم قائمة بالفعاليات القادمة على المنصة، مع تفاصيل كل فعالية ومواعيد التسجيل والمشاركة.'],
            ['شكر خاص للمشاركين', 'تتقدم إدارة المنصة بالشكر الجزيل لجميع الطلاب الذين شاركوا في الفعاليات الأخيرة، ونتمنى لهم مزيداً من التوفيق.'],
            ['تحديثات جديدة على المنصة', 'تم إطلاق تحديثات جديدة على منصة EVENTIFY تشمل تحسينات في الواجهة والأداء وتجربة المستخدم.'],
        ];

        foreach ($generalPosts as [$title, $body]) {
            $seq++;
            $orgId = $orgs[($seq - 1) % count($orgs)];
            $this->insertPost($orgId, null, 'general', $title, $body, $seq);
        }
    }

    private function insertPost(int $orgId, ?int $eventId, string $type, string $title, string $body, int $seq): void
    {
        $createdAt = $this->now->copy()->subDays((($seq * 3) % 50) + 1);

        DB::table('posts')->insert([
            'organization_id' => $orgId,
            'event_id' => $eventId,
            'type' => $type,
            'title' => $title,
            'body' => $body,
            'details' => null,
            'image' => null,
            'created_at' => $createdAt,
            'updated_at' => $createdAt,
        ]);
    }

    private function seedUserCourses(): void
    {
        $courses = [
            ['Python for Data Science', 'Coursera'],
            ['React - The Complete Guide', 'Udemy'],
            ['Laravel From Scratch', 'Laracasts'],
            ['Machine Learning Specialization', 'Coursera'],
            ['The Complete Web Developer Bootcamp', 'Udemy'],
            ['SQL for Data Analysis', 'Coursera'],
            ['Docker & Kubernetes', 'Udemy'],
            ['Figma UI/UX Design', 'Coursera'],
            ['JavaScript - Advanced Concepts', 'Frontend Masters'],
            ['Git & GitHub Complete Course', 'Udemy'],
            ['Flutter & Dart - The Complete Guide', 'Udemy'],
            ['Cybersecurity Essentials', 'Cisco NetAcad'],
            ['Java Programming Masterclass', 'Udemy'],
            ['Agile Project Management', 'Coursera'],
            ['Digital Marketing Fundamentals', 'Google'],
            ['Node.js - The Complete Guide', 'Udemy'],
            ['PHP for Beginners', 'Udemy'],
            ['Linux Command Line', 'edX'],
            ['C++ Fundamentals', 'Pluralsight'],
            ['Power BI for Analysts', 'Microsoft Learn'],
        ];

        $studentCount = count($this->studentIds);

        foreach ($courses as $i => [$title, $provider]) {
            $studentId = $this->studentIds[($i * 3) % $studentCount];
            $completedDaysAgo = (($i * 5) % 180) + 10;

            DB::table('courses')->insert([
                'user_id' => $studentId,
                'title' => $title,
                'provider' => $provider,
                'completed_at' => $this->now->copy()->subDays($completedDaysAgo),
                'created_at' => $this->now->copy()->subDays($completedDaysAgo + 30),
                'updated_at' => $this->now->copy()->subDays($completedDaysAgo),
            ]);
        }
    }

    private function seedChallengeSubmissions(): void
    {
        $challenges = [
            ['AI Chatbot Assistant', 'https://github.com/example/ai-chatbot', 'مساعد ذكي قائم على الذكاء الاصطناعي يجيب على الأسئلة الشائعة ويساعد المستخدمين.'],
            ['Weather Forecast App', 'https://github.com/example/weather-app', 'تطبيق يقدم توقعات الطقس لعدة مدن مع تنبيهات ذكية.'],
            ['E-commerce Platform', 'https://github.com/example/ecommerce', 'منصة تجارة إلكترونية كاملة مع إدارة المنتجات والطلبات.'],
            ['Task Management System', 'https://github.com/example/task-manager', 'نظام لإدارة المهام والمشاريع مع لوحات Kanban وتقارير.'],
            ['Portfolio Website', 'https://github.com/example/portfolio', 'موقع شخصي لعرض المهارات والمشاريع بشكل احترافي.'],
            ['Blog Platform', 'https://github.com/example/blog-platform', 'منصة تدوين بمزايا متقدمة لإدارة المقالات والتعليقات.'],
            ['Fitness Tracker', 'https://github.com/example/fitness-tracker', 'تطبيق لتتبع التمارين الرياضية والوجبات الغذائية.'],
            ['Recipe Sharing App', 'https://github.com/example/recipe-app', 'تطبيق لتبادل الوصفات بين المستخدمين مع تقييمات.'],
            ['Expense Manager', 'https://github.com/example/expense-manager', 'أداة لإدارة المصاريف الشخصية مع رسوم بيانية.'],
            ['Language Learning App', 'https://github.com/example/lang-app', 'تطبيق لتعلم اللغات الجديدة بطرق تفاعلية.'],
            ['Real-time Chat App', 'https://github.com/example/chat-app', 'تطبيق محادثة فوري باستخدام WebSockets.'],
            ['Online Quiz System', 'https://github.com/example/quiz-system', 'نظام اختبارات إلكترونية مع تصحيح تلقائي.'],
            ['Library Management System', 'https://github.com/example/library-mgmt', 'نظام إدارة مكتبة كاملة لاستعارة الكتب وتتبعها.'],
            ['Social Media Dashboard', 'https://github.com/example/social-dashboard', 'لوحة تحكم تحليلية لإدارة حسابات التواصل الاجتماعي.'],
            ['Booking System for Events', 'https://github.com/example/event-booking', 'نظام حجز فعاليات ومقاعد مع لوحة تحكم للمنظمين.'],
        ];

        $studentCount = count($this->studentIds);

        foreach ($challenges as $i => [$title, $link, $desc]) {
            $studentId = $this->studentIds[($i * 5) % $studentCount];
            $daysAgo = (($i * 4) % 100) + 5;

            DB::table('challenge_submissions')->insert([
                'user_id' => $studentId,
                'title' => $title,
                'link' => $link,
                'description' => $desc,
                'created_at' => $this->now->copy()->subDays($daysAgo),
                'updated_at' => $this->now->copy()->subDays($daysAgo),
            ]);
        }
    }

    private function seedSavedOpportunities(): void
    {
        $studentCount = count($this->studentIds);
        $eventCount = count($this->publishedEventIds);

        for ($i = 0; $i < 25; $i++) {
            $studentId = $this->studentIds[$i % $studentCount];
            $eventId = $this->publishedEventIds[($i * 2) % $eventCount];
            $daysAgo = (($i * 3) % 40) + 1;

            DB::table('saved_opportunities')->insertOrIgnore([
                'user_id' => $studentId,
                'event_id' => $eventId,
                'created_at' => $this->now->copy()->subDays($daysAgo),
                'updated_at' => $this->now->copy()->subDays($daysAgo),
            ]);
        }
    }
}