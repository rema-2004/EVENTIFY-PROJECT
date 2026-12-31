<?php

namespace Database\Seeders\Dataset;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * 1 admin + 55 students (50 active, 2 suspended, 2 banned, 1 google)
 * — fixed credentials for the team, deterministic names/majors/cities.
 */
class UserSeeder extends Seeder
{
    private const PASSWORD = 'Password123!';

    private array $firstNames = [
        'أحمد','محمد','عمر','خالد','يوسف','إبراهيم','سلطان','راشد','طارق','فادي',
        'ليث','زيد','معاذ','أنس','حمزة','عبدالله','قصي','مهند','نور','سارة',
        'لينا','رنا','هبة','ريم','دانا','مريم','آية','شهد','تالا','جنى',
        'سلمى','لمى','رؤى','بيان','غادة','إسراء','أسماء','بشرى','حنين','رغد',
    ];

    private array $lastNames = [
        'العلي','المحمد','الحسن','الخالدي','النعيمي','العبادي','الزعبي','الرواشدة',
        'العدوان','الطراونة','المجالي','الخصاونة','الشوابكة','القرالة','البطاينة',
        'النسور','العمري','الخوالدة','الصمادي','الحوراني',
    ];

    private array $majors = [
        'هندسة البرمجيات','علوم الحاسوب','نظم المعلومات الحاسوبية','الأمن السيبراني',
        'الذكاء الاصطناعي','هندسة الحاسوب','إدارة الأعمال','التسويق','التصميم الجرافيكي',
        'هندسة الكهرباء',
    ];

    private array $cities = [
        'عمّان','إربد','الزرقاء','العقبة','السلط','مأدبا','جرش','عجلون','الكرك','معان',
    ];

    private array $interestsPool = [
        'AI','Web Development','Mobile Apps','Cybersecurity','UI/UX',
        'Data Analysis','IoT','ريادة الأعمال','المسابقات الطلابية',
    ];

    public function run(): void
    {
        $hash = Hash::make(self::PASSWORD);
        $now = now();
        $rows = [];

        // 1) Admin
        $rows[] = $this->row([
            'name' => 'مدير منصة EVENTIFY',
            'email' => 'admin@eventify.local',
            'role' => 'admin',
            'status' => 'active',
            'headline' => 'مشرف منصة EVENTIFY',
            'about' => 'حساب المشرف العام لإدارة الفعاليات والمنظمات والمستخدمين على المنصة.',
        ], $hash, $now, 0);

        // 2) Fixed student account (part of the 55)
        $rows[] = $this->row([
            'name' => 'طالب تجريبي',
            'email' => 'student@eventify.local',
            'role' => 'user',
            'status' => 'active',
            'headline' => 'طالب جامعي | مهتم بالفعاليات والمسابقات',
            'about' => 'حساب طالب تجريبي لاختبار المنصة والمشاركة في الفعاليات.',
        ], $hash, $now, 1);

        // 3) 54 more students (student1..student54)
        for ($i = 1; $i <= 54; $i++) {
            $status = 'active';
            $provider = 'local';
            $googleId = null;

            if ($i <= 2) {
                $status = 'suspended';
            } elseif ($i <= 4) {
                $status = 'banned';
            } elseif ($i === 5) {
                $provider = 'google';
                $googleId = 'google-demo-student-5';
            }

            $name = $this->nameFor($i);
            $major = $this->majors[($i - 1) % count($this->majors)];
            $city = $this->cities[($i - 1) % count($this->cities)];
            $interest = $this->interestsPool[($i - 1) % count($this->interestsPool)];

            $rows[] = $this->row([
                'name' => $name,
                'email' => "student{$i}@eventify.local",
                'role' => 'user',
                'status' => $status,
                'provider' => $provider,
                'google_id' => $googleId,
                'password' => $provider === 'google' ? null : $hash,
                'headline' => "طالب {$major} | مهتم بـ {$interest}",
                'major' => $major,
                'city' => $city,
                'location' => "{$city}، الأردن",
                'about' => "طالب جامعي من {$city}، يدرس {$major} ويهتم بـ {$interest} والمشاركة في الفعاليات والمسابقات الطلابية.",
                'open_to_opportunities' => $status === 'active' ? 1 : 0,
                'interests' => json_encode([$interest, 'فعاليات جامعية', 'تطوير المهارات'], JSON_UNESCAPED_UNICODE),
            ], $hash, $now, $i + 1);
        }

        foreach (array_chunk($rows, 100) as $chunk) {
            DB::table('users')->insert($chunk);
        }
    }

    private function row(array $data, string $hash, $now, int $seq): array
    {
        return array_merge([
            'name' => '',
            'email' => '',
            'password' => $hash,
            'role' => 'user',
            'status' => 'active',
            'provider' => 'local',
            'google_id' => null,
            'phone' => '079' . str_pad((string) $seq, 7, '0', STR_PAD_LEFT),
            'headline' => null,
            'location' => 'عمّان، الأردن',
            'major' => null,
            'city' => null,
            'about' => null,
            'open_to_opportunities' => 1,
            'interests' => json_encode([], JSON_UNESCAPED_UNICODE),
            'experience' => json_encode([], JSON_UNESCAPED_UNICODE),
            'email_verified_at' => $now,
            'created_at' => $now,
            'updated_at' => $now,
        ], $data);
    }

    private function nameFor(int $i): string
    {
        $first = $this->firstNames[($i - 1) % count($this->firstNames)];
        $last = $this->lastNames[($i * 7) % count($this->lastNames)];

        return $first . ' ' . $last;
    }
}