<?php

namespace App\Support;

/**
 * Fixed lists for the student profile (stored as the key, shown as the label).
 * Edit the labels or add keys here only; nothing else needs to change.
 */
class ProfileOptions
{
    public const UNSPECIFIED = 'غير محدد';

    public const MAJORS = [
        'it' => 'تكنولوجيا المعلومات والبرمجة',
        'engineering' => 'الهندسة والتقنية',
        'data_ai' => 'علوم البيانات والذكاء الاصطناعي',
        'business' => 'إدارة الأعمال والريادة',
        'design' => 'التصميم وتجربة المستخدم',
        'other' => 'أخرى',
    ];

    public const CITIES = [
        'amman' => 'عمان',
        'irbid' => 'إربد',
        'zarqa' => 'الزرقاء',
        'balqa' => 'البلقاء',
        'madaba' => 'مأدبا',
        'karak' => 'الكرك',
        'tafilah' => 'الطفيلة',
        'maan' => 'معان',
        'aqaba' => 'العقبة',
        'jerash' => 'جرش',
        'ajloun' => 'عجلون',
        'mafraq' => 'المفرق',
    ];

    public static function majorLabel(?string $key): string
    {
        return $key === null ? self::UNSPECIFIED : (self::MAJORS[$key] ?? $key);
    }

    public static function cityLabel(?string $key): string
    {
        return $key === null ? self::UNSPECIFIED : (self::CITIES[$key] ?? $key);
    }
}