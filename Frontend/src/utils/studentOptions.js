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

// Stored keys (e.g. "data_ai", "irbid") → the label in the current language.
// "other" shows nothing (same as the profile page); an unknown value is shown as it is.
export const majorLabel = (key, ar) => {
    if (!key || key === 'other') return ''
    return MAJORS.find((m) => m.key === key)?.[ar ? 'ar' : 'en'] || key
}
export const cityLabel = (key, ar) => {
    if (!key) return ''
    return CITIES.find((c) => c.key === key)?.[ar ? 'ar' : 'en'] || key
}
