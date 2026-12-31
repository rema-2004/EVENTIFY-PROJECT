<?php

namespace Database\Seeders\Dataset;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * 26 organizations:
 *  - 1 fixed public account (org@eventify.local) — approved
 *  - 7 universities, 6 companies, 4 NGOs, 4 startups, 4 government (25)
 *  Status spread: 20 approved, 3 pending, 2 rejected, 1 suspended
 */
class OrganizationSeeder extends Seeder
{
    private const PASSWORD = 'Password123!';

    /** @var array<int, array{0: string, 1: string, 2: string}> */
    private array $universities = [
        ['الجامعة الأردنية', 'University of Jordan', 'عمّان'],
        ['جامعة العلوم والتكنولوجيا الأردنية', 'JUST', 'إربد'],
        ['الجامعة الهاشمية', 'Hashemite University', 'الزرقاء'],
        ['جامعة اليرموك', 'Yarmouk University', 'إربد'],
        ['جامعة الأميرة سمية للتكنولوجيا', 'PSUT', 'عمّان'],
        ['الجامعة الألمانية الأردنية', 'GJU', 'مأدبا'],
        ['جامعة مؤتة', 'Mutah University', 'الكرك'],
    ];

    private array $companies = [
        ['شركة أرامكس', 'Aramex', 'عمّان'],
        ['شركة زين الأردن', 'Zain Jordan', 'عمّان'],
        ['شركة أورنج الأردن', 'Orange Jordan', 'عمّان'],
        ['شركة طلبات الأردن', 'Talabat Jordan', 'عمّان'],
        ['شركة أمنية', 'Umniah', 'عمّان'],
        ['شركة ميكروسوفت الأردن', 'Microsoft Jordan', 'عمّان'],
    ];

    private array $ngos = [
        ['مؤسسة الملكة رانيا', 'Queen Rania Foundation', 'عمّان'],
        ['مؤسسة الحسين للسرطان', 'KHCC', 'عمّان'],
        ['جمعية إنجاز', 'INJAZ', 'عمّان'],
        ['جمعية تنمية المجتمع المحلي', 'CDS', 'إربد'],
    ];

    private array $startups = [
        ['ماكينة', 'Makina', 'عمّان'],
        ['ليو لابس', 'Leo Labs', 'عمّان'],
        ['مشوار', 'Mishwar', 'عمّان'],
        ['فيتنس ستارت', 'FitnessStart', 'الزرقاء'],
    ];

    private array $governments = [
        ['وزارة الاقتصاد الرقمي', 'MoDEE', 'عمّان'],
        ['وزارة التعليم العالي', 'MoHESR', 'عمّان'],
        ['المجلس الأعلى للشباب', 'HCY', 'عمّان'],
        ['هيئة تنشيط السياحة', 'JTB', 'عمّان'],
    ];

    public function run(): void
    {
        $hash = Hash::make(self::PASSWORD);
        $now = now();

        // Fixed public account
        $all = [[
            'name' => 'جامعة EVENTIFY النموذجية',
            'slug' => 'eventify-university',
            'email' => 'org@eventify.local',
            'type' => 'University',
            'city' => 'عمّان',
            'description' => 'منظمة تجريبية معتمدة لاختبار المنصة والمشاركة في الفعاليات.',
            'status' => 'approved',
        ]];

        // Remaining 25 from categorized pools
        $pools = [
            ['type' => 'University',   'items' => $this->universities],
            ['type' => 'Company',      'items' => $this->companies],
            ['type' => 'NGO',          'items' => $this->ngos],
            ['type' => 'Startup',      'items' => $this->startups],
            ['type' => 'Government',   'items' => $this->governments],
        ];

        $seq = 0;
        foreach ($pools as $pool) {
            foreach ($pool['items'] as $item) {
                $seq++;
                $status = 'approved';
                if ($seq >= 20 && $seq <= 22) {
                    $status = 'pending';
                } elseif ($seq === 23 || $seq === 24) {
                    $status = 'rejected';
                } elseif ($seq === 25) {
                    $status = 'suspended';
                }

                $all[] = [
                    'name' => $item[0],
                    'slug' => Str::slug($item[1]) . '-' . $seq,
                    'email' => "org{$seq}@eventify.local",
                    'type' => $pool['type'],
                    'city' => $item[2],
                    'description' => $item[0] . ' — منظمة أردنية معتمدة على منصة EVENTIFY.',
                    'status' => $status,
                ];
            }
        }

        foreach ($all as $index => $org) {
            $isApproved = $org['status'] === 'approved';
            $isPending = $org['status'] === 'pending';
            $isRejected = $org['status'] === 'rejected';

            $data = [
                'name' => $org['name'],
                'slug' => $org['slug'],
                'email' => $org['email'],
                'password' => $hash,
                'phone' => '06' . str_pad((string) ($index + 1), 7, '0', STR_PAD_LEFT),
                'status' => $org['status'],
                'type' => $org['type'],
                'description' => $org['description'],
                'city' => $org['city'],
                'country' => 'الأردن',
                'representative_name' => 'مندوب ' . Str::limit($org['name'], 24),
                'representative_title' => 'مسؤول الفعاليات',
                'representative_phone' => '079' . str_pad((string) ($index + 1), 7, '0', STR_PAD_LEFT),
                'website' => 'https://' . $org['slug'] . '.example.com',
                'created_at' => $now,
                'updated_at' => $now,
            ];

            if ($isApproved) {
                $data['verified_at'] = $now;
                $data['verification_submitted_at'] = $now;
                $data['authority_confirmed_at'] = $now;
                $data['accuracy_confirmed_at'] = $now;
            } elseif ($isPending) {
                $data['verification_submitted_at'] = $now->copy()->subDays(2);
            } elseif ($isRejected) {
                $data['verification_submitted_at'] = $now->copy()->subDays(4);
                $data['admin_notes'] = 'المستندات المرفوعة غير كافية، يرجى إعادة التقديم.';
                $data['rejection_count'] = 1;
            }

            DB::table('organizations')->insert($data);
        }
    }
}