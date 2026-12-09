// Allowed values of PATCH /profile { major, city } (the keys are what the API stores).
// One shared list so the profile page and the onboarding wizard never drift apart.
export const MAJORS = [
    { key: 'it', ar: 'تكنولوجيا المعلومات والبرمجة', en: 'IT & Programming' },
    { key: 'engineering', ar: 'الهندسة والتقنية', en: 'Engineering & Technology' },
    { key: 'data_ai', ar: 'علوم البيانات والذكاء الاصطناعي', en: 'Data Science & AI' },
    { key: 'business', ar: 'إدارة الأعمال والريادة', en: 'Business & Entrepreneurship' },
    { key: 'design', ar: 'التصميم وتجربة المستخدم', en: 'Design & UX' },
    { key: 'other', ar: 'أخرى', en: 'Other' },
]

export const CITIES = [
    { key: 'amman', ar: 'عمّان', en: 'Amman' },
    { key: 'irbid', ar: 'إربد', en: 'Irbid' },
    { key: 'zarqa', ar: 'الزرقاء', en: 'Zarqa' },
    { key: 'balqa', ar: 'البلقاء', en: 'Balqa' },
    { key: 'madaba', ar: 'مأدبا', en: 'Madaba' },
    { key: 'karak', ar: 'الكرك', en: 'Karak' },
    { key: 'tafilah', ar: 'الطفيلة', en: 'Tafilah' },
    { key: 'maan', ar: 'معان', en: 'Maan' },
    { key: 'aqaba', ar: 'العقبة', en: 'Aqaba' },
    { key: 'jerash', ar: 'جرش', en: 'Jerash' },
    { key: 'ajloun', ar: 'عجلون', en: 'Ajloun' },
    { key: 'mafraq', ar: 'المفرق', en: 'Mafraq' },
]
