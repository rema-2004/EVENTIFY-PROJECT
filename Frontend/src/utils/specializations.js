// Detailed fields of study, shown (searchable) when the student's major is "Other".
// Every field/specialization, grouped into categories (one entry per concept, no duplicates
// between a "broad" and a "granular" version of the same specialization).
export const SPECIALIZATION_CATEGORIES = [
    {
        id: 'tech_software',
        en: 'Tech & Software Development',
        ar: 'تطوير البرمجيات والتقنية',
        specializations: [
            { id: 'full_stack', en: 'Full Stack Developer', ar: 'مطور Full Stack' },
            { id: 'front_end', en: 'Front-End Developer', ar: 'مطور Front-End' },
            { id: 'back_end', en: 'Back-End Developer', ar: 'مطور Back-End' },
            { id: 'cs', en: 'Computer Science', ar: 'علوم الحاسوب' },
            { id: 'comp_eng', en: 'Computer Engineering', ar: 'هندسة الحاسوب' },
            { id: 'info_tech', en: 'Information Technology', ar: 'تكنولوجيا المعلومات' },
            { id: 'info_systems', en: 'Information Systems', ar: 'نظم المعلومات' },
            { id: 'sw_eng', en: 'Software Engineering', ar: 'هندسة البرمجيات' },
            { id: 'mobile_dev', en: 'Mobile App Developer (iOS/Android)', ar: 'مطور تطبيقات موبايل (iOS/Android)' },
            { id: 'game_developer', en: 'Game Developer', ar: 'مطور ألعاب' },
            { id: 'blockchain_dev', en: 'Blockchain Developer', ar: 'مطور بلوكتشين' },
            { id: 'qa_eng', en: 'QA / Test Automation Engineer', ar: 'مهندس ضمان جودة / أتمتة اختبار' },
            { id: 'solutions_architect', en: 'Solutions Architect', ar: 'مهندس حلول' },
            { id: 'it_support', en: 'IT Support & Systems Admin', ar: 'دعم فني وإدارة أنظمة' },
        ],
    },
    {
        id: 'ai_data',
        en: 'AI, Data & Analytics',
        ar: 'الذكاء الاصطناعي والبيانات',
        specializations: [
            { id: 'ai_eng', en: 'Artificial Intelligence Engineer', ar: 'مهندس ذكاء اصطناعي' },
            { id: 'ml_eng', en: 'Machine Learning Engineer', ar: 'مهندس تعلم آلة' },
            { id: 'data_analyst', en: 'Data Analyst', ar: 'محلل بيانات' },
            { id: 'data_scientist', en: 'Data Scientist', ar: 'عالم بيانات' },
            { id: 'data_eng', en: 'Data Engineering & Big Data', ar: 'هندسة البيانات والبيانات الضخمة' },
            { id: 'math_stats', en: 'Mathematics & Statistics', ar: 'الرياضيات والإحصاء' },
            { id: 'statistics_actuarial', en: 'Statistics & Actuarial Science', ar: 'إحصاء وعلوم اكتوارية' },
        ],
    },
    {
        id: 'cloud_security_infra',
        en: 'Cloud, Security & Infrastructure',
        ar: 'الحوسبة السحابية والأمن والبنية التحتية',
        specializations: [
            { id: 'devops_eng', en: 'DevOps Engineer', ar: 'مهندس DevOps' },
            { id: 'cloud_arch', en: 'Cloud Solutions Architect', ar: 'مهندس حلول سحابية' },
            { id: 'cyber_analyst', en: 'Cybersecurity Analyst', ar: 'محلل أمن سيبراني' },
            { id: 'network_eng', en: 'Network Engineer', ar: 'مهندس شبكات' },
            { id: 'embedded_eng', en: 'Embedded Systems & IoT Engineer', ar: 'مهندس أنظمة مدمجة وإنترنت الأشياء' },
        ],
    },
    {
        id: 'design_creative',
        en: 'Design, UX & Creative',
        ar: 'التصميم والإبداع',
        specializations: [
            { id: 'ui_ux_designer', en: 'UI/UX Designer', ar: 'مصمم UI/UX' },
            { id: 'product_designer', en: 'Product Designer', ar: 'مصمم منتج' },
            { id: 'graphic_designer', en: 'Graphic & Visual Designer', ar: 'مصمم جرافيك وبصري' },
            { id: 'animation_motion', en: 'Animation & Motion Graphics', ar: 'رسوم متحركة وموشن جرافيك' },
            { id: 'video_editor', en: 'Video Editor / Content Creator', ar: 'مونتير فيديو / صانع محتوى' },
            { id: 'fashion_design', en: 'Fashion Design', ar: 'تصميم أزياء' },
            { id: 'interior_design', en: 'Interior Design', ar: 'تصميم داخلي' },
            { id: 'fine_arts', en: 'Fine Arts', ar: 'فنون جميلة' },
            { id: 'music', en: 'Music & Performing Arts', ar: 'موسيقى وفنون أدائية' },
        ],
    },
    {
        id: 'engineering',
        en: 'Engineering',
        ar: 'الهندسة',
        specializations: [
            { id: 'electrical_eng', en: 'Electrical Engineer', ar: 'مهندس كهرباء' },
            { id: 'mechanical_eng', en: 'Mechanical Engineer', ar: 'مهندس ميكانيكي' },
            { id: 'civil_eng_spec', en: 'Civil Engineer', ar: 'مهندس مدني' },
            { id: 'architecture', en: 'Architecture', ar: 'عمارة' },
            { id: 'urban_planning', en: 'Urban Planning', ar: 'تخطيط عمراني' },
            { id: 'biomedical_eng_spec', en: 'Biomedical Engineer', ar: 'مهندس طبي حيوي' },
            { id: 'aerospace_eng', en: 'Aerospace Engineering', ar: 'هندسة طيران وفضاء' },
            { id: 'chemical_eng', en: 'Chemical Engineering', ar: 'هندسة كيميائية' },
            { id: 'mining_eng', en: 'Mining & Petroleum Engineering', ar: 'هندسة تعدين وبترول' },
            { id: 'renewable_energy', en: 'Renewable & Sustainable Energy', ar: 'طاقة متجددة ومستدامة' },
            { id: 'robotics', en: 'Robotics & Mechatronics', ar: 'الروبوتات والميكاترونكس' },
            { id: 'industrial_eng', en: 'Industrial Engineering', ar: 'الهندسة الصناعية' },
        ],
    },
    {
        id: 'business_management',
        en: 'Business, Management & Finance',
        ar: 'الأعمال والإدارة والمال',
        specializations: [
            { id: 'business_analyst', en: 'Business Analyst', ar: 'محلل أعمال' },
            { id: 'business_admin', en: 'Business Administration', ar: 'إدارة أعمال' },
            { id: 'entrepreneurship', en: 'Entrepreneurship & Startups', ar: 'ريادة أعمال ومشاريع ناشئة' },
            { id: 'project_manager', en: 'Technical Project Manager', ar: 'مدير مشاريع تقنية' },
            { id: 'accountant', en: 'Accounting & Finance', ar: 'محاسبة ومالية' },
            { id: 'economist', en: 'Economics', ar: 'اقتصاد' },
            { id: 'hr_specialist', en: 'Human Resources Specialist', ar: 'مختص موارد بشرية' },
            { id: 'supply_chain', en: 'Supply Chain & Logistics', ar: 'سلاسل إمداد ولوجستيات' },
            { id: 'digital_marketer', en: 'Digital Marketing & E-commerce', ar: 'تسويق رقمي وتجارة إلكترونية' },
            { id: 'fintech', en: 'Business & Finance Tech', ar: 'تكنولوجيا المال والأعمال' },
            { id: 'mis', en: 'MIS & Business Tech', ar: 'نظم معلومات وتكنولوجيا أعمال' },
            { id: 'tourism_hospitality', en: 'Tourism & Hospitality Management', ar: 'إدارة سياحة وضيافة' },
        ],
    },
    {
        id: 'health_medicine',
        en: 'Health & Medicine',
        ar: 'الصحة والطب',
        specializations: [
            { id: 'medicine', en: 'Medicine', ar: 'طب' },
            { id: 'dentistry', en: 'Dentistry', ar: 'طب أسنان' },
            { id: 'pharmacy', en: 'Pharmacy', ar: 'صيدلة' },
            { id: 'nursing', en: 'Nursing', ar: 'تمريض' },
            { id: 'public_health', en: 'Public Health', ar: 'صحة عامة' },
            { id: 'nutrition', en: 'Nutrition & Dietetics', ar: 'تغذية وحمية' },
            { id: 'physiotherapy', en: 'Physiotherapy', ar: 'علاج طبيعي' },
            { id: 'veterinary', en: 'Veterinary Medicine', ar: 'طب بيطري' },
            { id: 'sports_science', en: 'Sports Science', ar: 'علوم رياضية' },
        ],
    },
    {
        id: 'science_research',
        en: 'Science & Research',
        ar: 'العلوم والبحث العلمي',
        specializations: [
            { id: 'physics', en: 'Physics', ar: 'فيزياء' },
            { id: 'chemistry', en: 'Chemistry', ar: 'كيمياء' },
            { id: 'biology', en: 'Biology', ar: 'أحياء' },
            { id: 'environmental_science', en: 'Environmental Science', ar: 'علوم بيئية' },
            { id: 'geology', en: 'Geology & Earth Sciences', ar: 'جيولوجيا وعلوم الأرض' },
            { id: 'agriculture', en: 'Agriculture & Agribusiness', ar: 'زراعة وأعمال زراعية' },
            { id: 'food_science', en: 'Food Science & Technology', ar: 'علوم وتكنولوجيا الأغذية' },
            { id: 'research_academic', en: 'Academic Researcher', ar: 'باحث أكاديمي' },
        ],
    },
    {
        id: 'humanities_social',
        en: 'Humanities, Law & Social Sciences',
        ar: 'الإنسانيات والقانون والعلوم الاجتماعية',
        specializations: [
            { id: 'law', en: 'Law & Legal Studies', ar: 'قانون ودراسات قانونية' },
            { id: 'international_relations', en: 'International Relations', ar: 'علاقات دولية' },
            { id: 'political_science', en: 'Political Science', ar: 'علوم سياسية' },
            { id: 'psychology', en: 'Psychology', ar: 'علم النفس' },
            { id: 'sociology', en: 'Sociology', ar: 'علم اجتماع' },
            { id: 'education', en: 'Education & Teaching', ar: 'تربية وتعليم' },
            { id: 'translator', en: 'Translation & Languages', ar: 'ترجمة ولغات' },
            { id: 'journalist', en: 'Journalism & Media', ar: 'صحافة وإعلام' },
            { id: 'library_info_science', en: 'Library & Information Science', ar: 'مكتبات وعلم معلومات' },
        ],
    },
    {
        id: 'other',
        en: 'Other',
        ar: 'أخرى',
        specializations: [
            { id: 'other', en: 'Other / Not Listed', ar: 'تخصص آخر غير مذكور' },
        ],
    },
]

// Flattened, searchable list of every specialization across all categories
export const ALL_SPECIALIZATIONS = SPECIALIZATION_CATEGORIES.flatMap((category) =>
    category.specializations.map((spec) => ({ ...spec, categoryId: category.id }))
)

/** Lowercase + unify Arabic letter variants and drop the "ال" prefix / "علم↔علوم", so "علم حاسوب" finds "علوم الحاسوب". */
export const normalizeForSearch = (text) => String(text || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ً-ْ]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.startsWith('ال') && w.length > 3 ? w.slice(2) : w).replace(/^علم$/, 'علوم'))
    .join(' ')

/** Every typed word must start a word of the specialization name (Arabic or English). */
export const searchSpecializations = (query, limit = 12) => {
    const words = normalizeForSearch(query).split(' ').filter(Boolean)
    if (!words.length) return []
    return ALL_SPECIALIZATIONS.filter((spec) => {
        const hay = `${normalizeForSearch(spec.ar)} ${normalizeForSearch(spec.en)}`.split(/[\s/()&,-]+/)
        return words.every((w) => hay.some((h) => h.startsWith(w)))
    }).slice(0, limit)
}
