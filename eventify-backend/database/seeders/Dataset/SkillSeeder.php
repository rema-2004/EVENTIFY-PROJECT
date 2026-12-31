<?php

namespace Database\Seeders\Dataset;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class SkillSeeder extends Seeder
{
    /** @var array<int, array{0: string, 1: string}> [name, slug] */
    private array $skills = [
        ['Python', 'python'],
        ['JavaScript', 'javascript'],
        ['React', 'react'],
        ['Node.js', 'node-js'],
        ['PHP', 'php'],
        ['Laravel', 'laravel'],
        ['Java', 'java'],
        ['C++', 'cpp'],
        ['SQL', 'sql'],
        ['Machine Learning', 'machine-learning'],
        ['الذكاء الاصطناعي', 'artificial-intelligence'],
        ['تحليل البيانات', 'data-analysis'],
        ['UI/UX Design', 'ui-ux-design'],
        ['Figma', 'figma'],
        ['إدارة المشاريع', 'project-management'],
        ['التسويق الرقمي', 'digital-marketing'],
        ['كتابة المحتوى', 'content-writing'],
        ['Android', 'android'],
        ['Flutter', 'flutter'],
        ['Git & GitHub', 'git-github'],
        ['Linux', 'linux'],
        ['Docker', 'docker'],
        ['Cybersecurity', 'cybersecurity'],
        ['أمن المعلومات', 'information-security'],
        ['IoT', 'iot'],
        ['الروبوتات', 'robotics'],
        ['Microsoft Excel', 'microsoft-excel'],
        ['Power BI', 'power-bi'],
        ['التصميم الجرافيكي', 'graphic-design'],
        ['Adobe Photoshop', 'adobe-photoshop'],
        ['إدارة الفرق', 'team-management'],
        ['ريادة الأعمال', 'entrepreneurship'],
        ['Communication Skills', 'communication-skills'],
        ['البحث العلمي', 'scientific-research'],
    ];

    public function run(): void
    {
        foreach ($this->skills as [$name, $slug]) {
            if (DB::table('skills')->where('slug', $slug)->exists()) {
                DB::table('skills')->where('slug', $slug)->update(['name' => $name, 'updated_at' => now()]);
            } else {
                DB::table('skills')->insert([
                    'name' => $name,
                    'slug' => $slug,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }
    }
}